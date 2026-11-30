/* tcells — How helper, killer and regulatory T cells differ and work together.

question:  Three T cells look alike under a microscope: what makes one a helper, one a killer, one a brake, and how
           do they work as one team?
hook:      the small grip (co-receptor) beside each T cell's receptor: four beads (CD4) on the helper and the
           regulator, two knobbed stalks (CD8) on the killer. It decides which cup (MHC) the cell can clamp, and so
           which cell it talks to. Opened in lenses on the three look-alike cells, kept to the end.
wrong:     "every T cell kills infected cells": the helper is pushed against an infected cell, nothing grips, it
           drifts off, and the cell lives on.
toy:       one killer, one helper, one infected cell. Each IL-2 dose makes the killer split in two:
           1 -> 2 -> 4 -> 8 -> 16 after ROUNDS = 4 rounds. With the brake on, 16 die back to SURV = 2.
picture:   a violet T cell with a plum nucleus and a fringe of receptors, docked on a pink infected cell.
chain:     virus gets in -> the infected cell holds up scraps in cups (MHC I) [cups with dark scraps on the pink rim]
           -> the killer docks, its receptor fits a scrap, CD8 clamps the cup [lens: stalks swing onto the cup]
           -> the helper clamps a two-legged cup (MHC II) on a scout cell with CD4 [lens on the second contact]
           -> the helper pours out IL-2 [dots stream from helper to killer]
           -> the killer splits in two, again and again [cells part, 1 to 16, count climbs]
           -> the killer's granules slide to the contact and fire [paper granules move, dots cross the gap]
           -> perforin punches holes [rings open in the target's skin, in the lens]
           -> the target shrinks and falls apart [outline blebs and shrinks]
           -> the regulator soaks up IL-2 [the dot streams bend into the regulator]
           -> starved, the killers die back [14 of 16 fade, count falls to 2]
moments:   trio: three lenses show three grips · wrong: helper bumps and drifts off · lock: stalks clamp the cup ·
           help: four beads clamp the two-legged cup · pool: one killer splits to sixteen · kill: holes open and the
           cell falls apart · brake: the streams bend into the regulator · auto: a healthy cell is killed ·
           nohelp: the helper fades and the killer stays one
terms:     MHC (the cup) · CD8 (the killer's knobbed stalks) · CD4 (the four-bead stalk) · cytokine / IL-2 (the
           signal molecules) · perforin (the hole punch) · regulatory T cell (the brake)
breaks:    no brake -> a killer kills a healthy cell (autoimmune disease); no helpers (HIV) -> the killer stays one.
remember:  The helper calls for more killers, the killer punches holes in infected cells, and the regulator soaks up
           the call so the fight stops.

anatomy:   T cell: round body*, big nucleus (plum), receptor fringe* (Y-shaped receptor), co-receptor grip*
           (CD4 four beads / CD8 two knobbed stalks), granules* (killer only, paper), IL-2 catcher cups (regulator).
           Target: pink body, nucleus ring, cups on stems (MHC I one leg*, MHC II two legs on the scout), scrap in
           the cup*, virus particles inside (paper hexagons), pores (violet rings) when struck.
medium:    IL-2 molecules drift from the helper across to the killer (dots on curved paths, slow); the regulator
           bends them into itself. Perforin crosses the narrow gap of the contact, fast and short.
scales:    wide: three cells side by side · close: one T cell docked on one target · micro: lens on the contact,
           receptor, scrap, cup and grip.
doubts:    "they look the same, so what differs?" -> trio lenses · "why can't the helper kill?" -> wrong scene (no
           grip fits, no granules) · "how does the killer know which cell?" -> lock lens (scrap in cup, clamp) ·
           "how does the helper help?" -> pool (IL-2 reaches killer, killer splits) · "how does it kill?" -> kill
           lens (granules move, holes) · "what stops it?" -> brake (streams bend into regulator, killers die back)
*/
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words;

  /* ---------------------------------------------------------------- numbers (computed) */
  var ROUNDS = 4, KILLERS = Math.pow(2, ROUNDS), SURV = 2;
  var STEPS = []; for (var g0 = 1; g0 <= ROUNDS; g0++) STEPS.push(Math.pow(2, g0));      /* 2, 4, 8, 16 */
  if (KILLERS !== 16 || STEPS.join() !== '2,4,8,16') throw new Error('tcells: doubling toy');
  var W_STEPS = STEPS.map(function (v) { return words(fmt(v, 0)); });

  /* ---------------------------------------------------------------- geometry helpers */
  var D2R = Math.PI / 180;
  function pol(r, a) { return [r * Math.cos(a * D2R), -r * Math.sin(a * D2R)]; }           /* a in degrees, ccw */
  function at(s, w, a) { var c = Math.cos(a * D2R), s1 = Math.sin(a * D2R); return [s * c + w * s1, -s * s1 + w * c]; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function E(t) { return F.filmEase(t); }
  function circ(cx, cy, r, n) { return F.geo.ellipse(cx, cy, r, r, n || 48); }
  function arcPts(cx, cy, r, a0, a1, n) { var p = []; for (var i = 0; i <= n; i++) { var a = lerp(a0, a1, i / n); var q = pol(r, a); p.push([cx + q[0], cy + q[1]]); } return p; }
  function quad(a, b, c, n) { var p = []; for (var i = 0; i <= n; i++) { var t = i / n, u = 1 - t; p.push([u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]]); } return p; }

  /* ---------------------------------------------------------------- the hero: a T cell (helper, killer, reg) */
  var TR = 100, NR = 12, TIP = TR + 27;               /* body radius, receptors round it, receptor tip radius */
  var GRAN_REST = [[52, -62], [74, -22], [70, 30], [44, 66], [16, -84], [10, 86]];
  var GRAN_DOCK = [[88, -26], [90, -9], [90, 9], [88, 26], [78, -40], [78, 40]];
  /* o: { name, clamp 0..1 (grip swings onto the cup at angle 0), gran 0..1 (granules to the contact side) } */
  function tcell(S, pose, kind, o) {
    o = o || {};
    var L = F.look, G = F.geo;
    return L.figure(S, o.name || ('t-' + kind), pose, function (P) {
      var fine = P.k >= 2.4, body = P(circ(0, 0, TR, 72));
      if (fine) {
        for (var i = 0; i < NR; i++) {
          var a = i * 360 / NR, near0 = (i === 0) ? (o.clamp || 0) : 0;
          /* the receptor: a stem and two arms, a Y */
          var b = pol(TR - 4, a), top = pol(TR + 13, a);
          L.path(S, P([b, top, pol(TIP, a + 6)]), { color: 'a2', w: P.len(4.5) });
          L.path(S, P([top, pol(TIP, a - 6)]), { color: 'a2', w: P.len(4.5) });
          var ca = a + lerp(13, 6.5, E(near0));
          if (kind === 'killer') {            /* CD8: two stalks, each with a knob */
            [ca - 1.6, ca + 1.6].forEach(function (cb, j) {
              L.path(S, P([pol(TR - 4, cb), pol(TR + 15, cb)]), { color: 'a2', w: P.len(3) });
              var h = pol(TR + 20 + 1.5 * j, cb); L.disc(S, P([h])[0][0], P([h])[0][1], P.len(5.2), { color: 'a2' });
            });
          } else {                             /* CD4: a stalk of four beads */
            for (var bd = 0; bd < 4; bd++) { var h4 = P([pol(TR + 4 + 8 * bd, ca)])[0]; L.disc(S, h4[0], h4[1], P.len(4.3), { color: 'a2' }); }
          }
          if (kind === 'reg') {                /* IL-2 catcher (CD25): a cup on a short stem, open outward */
            var cc = pol(TR + 17, a - 15);
            L.path(S, P([pol(TR - 4, a - 15), pol(TR + 10, a - 15)]), { color: 'a2', w: P.len(3) });
            L.path(S, P(arcPts(cc[0], cc[1], 7, a - 15 + 60, a - 15 + 300, 14)), { color: 'a2', w: P.len(3.2) });
          }
        }
      } else {
        L.along(S, P(circ(0, 0, TR + 7, 72)), { mark: 'tick', pitch: P.len(20), len: P.len(14), w: P.len(4), color: 'a2' });
      }
      L.path(S, P(G.ellipse(-20, 4, 58, 56, 48)), { fill: 'a1', stroke: false });   /* nucleus: pink first, prints plum */
      L.path(S, body, { fill: 'a2', stroke: false });
      if (kind === 'killer') {
        var gq = E(o.gran || 0);
        GRAN_REST.forEach(function (p, j) {
          var q = P([[lerp(p[0], GRAN_DOCK[j][0], gq), lerp(p[1], GRAN_DOCK[j][1], gq)]])[0];
          L.disc(S, q[0], q[1], P.len(8.5), { color: 'paper' });
        });
      }
      L.shade(S, body, { light: 135, color: 'a1' });
      L.shine(S, body, { light: 135, size: 0.12 });
    });
  }

  /* ---------------------------------------------------------------- the target: infected / healthy / scout cell */
  var HR = 150, NC = 12;
  function hrad(kind, a, die) {
    var r = HR;
    if (kind === 'scout') r = HR * (0.8 + 0.32 * Math.pow(Math.max(0, Math.cos(5 * (a - 36) * D2R)), 3));
    return r * (1 - 0.24 * die) * (1 + 0.08 * die * Math.sin(9 * a * D2R));
  }
  function reach(kind) { return hrad(kind, 180, 0) + 17; }          /* cup scrap distance from the centre at the contact */
  var VIRUS = [[40, -70], [86, 20], [20, 84], [-60, 70], [-80, -40], [-20, -96]];
  /* o: { die 0..1, pores 0..1 } */
  function host(S, pose, kind, o) {
    o = o || {};
    var L = F.look, G = F.geo, die = o.die || 0;
    return L.figure(S, 'h-' + kind, pose, function (P) {
      var out = []; for (var k = 0; k < 120; k++) { var a = k * 3; out.push(pol(hrad(kind, a, die), a)); }
      for (var i = 0; i < NC; i++) {           /* the cups (MHC), one leg or two, each holding a scrap */
        var ac = 180 + i * 360 / NC, R = hrad(kind, ac, die);
        if (kind === 'scout') { [-5, 5].forEach(function (w) { L.path(S, P([at(R - 6, w, ac), at(R + 10, w, ac)]), { color: 'a1', w: P.len(3.5) }); }); }
        else L.path(S, P([at(R - 6, 0, ac), at(R + 10, 0, ac)]), { color: 'a1', w: P.len(4.5) });
        L.path(S, P([at(R + 23, -11, ac), at(R + 10, -9, ac), at(R + 10, 9, ac), at(R + 23, 11, ac)]), { color: 'a1', w: P.len(5) });
        var sp = P([at(R + 17, 0, ac)])[0];
        if (kind === 'healthy') L.disc(S, sp[0], sp[1], P.len(6), { color: 'a1', hollow: true });
        else L.disc(S, sp[0], sp[1], P.len(6), { color: 'ink' });
      }
      L.path(S, P(out), { fill: 'a1', stroke: false, closed: true });
      L.within(S, P(out), function () {
        var s = (1 - 0.24 * die);
        L.path(S, P(circ(30 * s, 10 * s, 58 * s * (1 - 0.3 * die), 40)), { color: 'paper', w: P.len(6), closed: true });
        if (kind === 'infected') VIRUS.forEach(function (v) { L.path(S, P(G.regular(6, v[0] * s, v[1] * s, 13, 0)), { color: 'paper', w: P.len(4), closed: true }); });
        if (kind === 'scout') L.texture(S, P(out), 'stipple', { n: 26, size: P.len(4), color: 'paper', seed: 'scout' });
      });
      var pq = E(o.pores || 0);
      if (pq > 0.01) [165, 195, 158, 202].forEach(function (ap) {
        var pp = P([pol(hrad(kind, ap, die), ap)])[0];
        L.disc(S, pp[0], pp[1], P.len(9 * pq), { color: 'a2' });
        L.disc(S, pp[0], pp[1], P.len(4.5 * pq), { color: 'paper' });
      });
      L.shade(S, P(out), { light: 135, color: 'a2', depth: 0.12 });
      L.shine(S, P(out), { light: 135, size: 0.1 });
    });
  }

  /* ---------------------------------------------------------------- scene: three look-alike cells */
  var TX = [400, 960, 1520], TY = 540, TK = 1.6, KINDS = ['helper', 'killer', 'reg'];
  var TNAME = ['HELPER', 'KILLER', 'REGULATOR'], TJOB = ['CALLS', 'KILLS', 'BRAKES'];
  function trio(S, c) {
    var L = F.look;
    TX.forEach(function (x, i) {
      c.part('cell:' + i, function () { tcell(S, { x: x, y: TY, k: TK }, KINDS[i], { name: 'trio' + i }); });
    });
    TX.forEach(function (x, i) {
      c.part('lens:' + i, function () {
        L.lens(S, { at: [x, TY - (TR + 12) * TK], r: 44, to: [x, 192], R: 132 }, function (Z) {
          tcell(S, Z.pose({ x: x, y: TY, k: TK }), KINDS[i], { name: 'trioz' + i });
        });
      });
    });
    TX.forEach(function (x, i) { c.part('name:' + i, function () { L.label(S, TNAME[i], x, 790, { size: 56 }); }); });
    TX.forEach(function (x, i) { c.part('job:' + i, function () { L.label(S, TJOB[i], x, 890, { size: 52, color: 'a1' }); }); });
  }

  /* ---------------------------------------------------------------- scene: one T cell meets one target */
  var HX = 1240, HY = 730, KS = 1.5;
  function meet(kindT, kindH, nameT, nameH) {
    var R0 = reach(kindH), XD = HX - (TIP + R0) * KS, XF = XD - 380;
    var CX = Math.round((XD + TR * KS + HX - hrad(kindH, 180, 0) * KS) / 2);
    var LX = CX, LY = HY, LR = 48, WX = CX, WY = 268, WR = 200;
    return function (S, c) {
      var L = F.look, dock = c.v('dock', 0), clamp = c.v('clamp', 0), gran = c.v('gran', 0), fire = c.v('fire', 0);
      var pore = c.v('pore', 0), die = c.v('die', 0);
      var tpose = { x: lerp(XF, XD, dock), y: HY, k: KS }, hpose = { x: HX, y: HY, k: KS };
      var oT = { clamp: clamp, gran: gran }, oH = { die: die, pores: pore };
      var tb = null, hb = null;
      var perf = [-14, 0, 14].map(function (dy) { return quad([XD + (TR - 6) * KS, HY + dy], [CX, HY + dy * 1.6], [HX - (hrad(kindH, 180, 0) - 4) * KS, HY + dy * 1.4], 12); });
      c.part('host', function () { hb = host(S, hpose, kindH, oH); });
      c.part('tc', function () { tb = tcell(S, tpose, kindT, oT); });
      c.part('lens', function () {
        L.lens(S, { at: [LX, LY], r: LR, to: [WX, WY], R: WR }, function (Z) {
          host(S, Z.pose(hpose), kindH, oH);
          tcell(S, Z.pose(tpose), kindT, oT);
          if (fire > 0.02) c.dim(Math.min(1, fire * 1.5), function () { L.flow(S, perf, { t: c.now, dots: true, speed: 26, w: 9, via: Z }); });
        });
      });
      c.part('name:tc', function () {
        var b = L.label(S, nameT, 470, 430, { size: 54 });
        L.link(S, b, { x: tpose.x - 60, y: HY - 170, w: 120, h: 40, cx: tpose.x, cy: HY - 150, r: 40, b: HY - 130 }, { color: 'a2' });
      });
      c.part('name:host', function () {
        var b = L.label(S, nameH, 1600, 400, { size: 54 });
        L.link(S, b, { x: HX + 40, y: HY - 290, w: 200, h: 40, cx: HX + 140, cy: HY - 270, r: 40, b: HY - 250 }, { color: 'a2' });
      });
      c.part('term:mhc', function () { L.term(S, 'MHC', 1470, 160); });
      c.part('term:cd8', function () { L.term(S, 'CD8', 470, 160); });
      c.part('term:cd4', function () { L.term(S, 'CD4', 470, 160); });
      c.part('term:perf', function () { L.term(S, 'perforin', 1470, 160); });
    };
  }
  var mWrong = meet('helper', 'infected', 'HELPER', 'INFECTED CELL');
  var mLock = meet('killer', 'infected', 'KILLER', 'INFECTED CELL');
  var mHelp = meet('helper', 'scout', 'HELPER', 'SCOUT CELL');
  var mAuto = meet('killer', 'healthy', 'KILLER', 'HEALTHY CELL');

  /* ---------------------------------------------------------------- scene: the helper's signal and the killers */
  var PH = [340, 450], PK = [1230, 450], PR = [800, 850], PITCH = 100;
  var RG = [140, 90, 84, 46, 44];                   /* a killer's radius after each round */
  var OFF = [[PITCH, 0], [0, PITCH], [PITCH / 2, 0], [0, PITCH / 2]];
  function kpos(g, j) {
    var x = PK[0], y = PK[1];
    for (var l = 1; l <= g; l++) { var s = ((j >> (g - l)) & 1) ? 1 : -1; x += s * OFF[l - 1][0]; y += s * OFF[l - 1][1]; }
    return [x, y];
  }
  var DYS = [-96, -48, 0, 48, 96];
  var TO_K = DYS.map(function (d) { return quad([PH[0] + 175, PH[1] + d * 0.7], [800, PH[1] + d * 1.5], [1040, PK[1] + d * 0.8], 22); });
  var TO_R = DYS.map(function (d) { return quad([PH[0] + 175, PH[1] + d * 0.7], [700 + d * 0.6, PH[1] + 120 + d * 0.5], [PR[0] + d * 0.7, PR[1] - 140 + Math.abs(d) * 0.25], 22); });
  var LIVE = function (j) { return j === 0 || j === 15; };      /* the two that stay when the killers die back */
  function makePool(gen0) {
    return function (S, c) {
      var L = F.look, G = F.geo;
      var gen = c.v('gen', gen0), brake = c.v('brake', 0), calm = c.v('calm', 0), gone = c.v('gone', 0);
      var g = Math.min(Math.floor(gen), ROUNDS - 1), u = Math.min(1, gen - g);
      var hb = null, kb = null, rb = null;
      c.part('cell:helper', function () {
        c.dim(1 - 0.85 * gone, function () { hb = tcell(S, { x: PH[0], y: PH[1], k: 1.55 * (1 - 0.25 * gone) }, 'helper', { name: 'ph' }); });
      });
      c.part('cell:killer', function () {
        var n = Math.pow(2, g + 1);
        for (var j = 0; j < n; j++) {
          var a = kpos(g, j >> 1), b = kpos(g + 1, j), q = E(u);
          var k = lerp(RG[g], RG[g + 1], q) / TR, pos = [lerp(a[0], b[0], q), lerp(a[1], b[1], q)];
          if (u < 0.001 && (j & 1)) continue;                     /* not yet split: one cell, not two on top */
          var alpha = (gen >= ROUNDS - 0.001 && !LIVE(j)) ? 1 - E(calm) : 1;
          if (gen < 0.001) { pos = kpos(0, 0); k = RG[0] / TR; }
          (function (pos, k, j) { c.dim(alpha, function () { tcell(S, { x: pos[0], y: pos[1], k: k }, 'killer', { name: 'pk' + j }); }); })(pos, k, j);
        }
      });
      c.part('cell:treg', function () { rb = tcell(S, { x: PR[0], y: PR[1], k: 1.25 }, 'reg', { name: 'pr' }); });
      c.part('il2', function () {
        var lines = TO_K.map(function (l, i) { return G.tween(l, TO_R[i], E(brake)); });
        L.flow(S, lines, { t: c.now, dots: true, speed: 140, w: 10, every: 0.7 });
      });
      c.part('name:helper', function () { L.label(S, 'HELPER', PH[0], 160, { size: 54 }); });
      c.part('name:killer', function () { L.label(S, 'KILLER', PK[0], 160, { size: 54 }); });
      c.part('name:treg', function () { L.label(S, 'REGULATOR', 1300, 880, { size: 54 }); });
      c.part('count', function () {
        var n = gen >= ROUNDS - 0.001 ? Math.round(lerp(KILLERS, SURV, E(calm))) : Math.pow(2, Math.round(gen));
        L.num(S, fmt(n, 0), 1700, PK[1], { size: 240 });
      });
      c.part('term:cyto', function () { L.term(S, 'cytokine: IL-2', 800, 160); });
      c.part('term:treg', function () { L.term(S, 'regulatory T cell', 1300, 990); });
    };
  }
  var pool = makePool(0), pool2 = makePool(ROUNDS);

  /* ---------------------------------------------------------------- scene: the textbook view */
  var RX = [400, 960, 1520], RFY = 300;
  var RMARK = ['\\mathrm{CD4^{+}}', '\\mathrm{CD8^{+}}', '\\mathrm{CD4^{+}\\,CD25^{+}}'], RJOB = ['IL-2', 'PERFORIN', 'BRAKE'];
  function roles(S, c) {
    var L = F.look, boxes = RX.map(function (x) { return { x: x - 140, y: RFY - 140, w: 280, h: 280, cx: x, cy: RFY, r: 140, b: RFY + 140 }; });
    ['h', 'k', 'r'].forEach(function (key, i) {
      c.part(key, function () {
        tcell(S, { x: RX[i], y: RFY, k: 1.25 }, KINDS[i], { name: 'role' + i });
        L.label(S, TNAME[i], RX[i], 540, { size: 56 });
        L.eq(S, RMARK[i], RX[i], 670, { size: i === 2 ? 78 : 96 });
        L.label(S, RJOB[i], RX[i], 810, { size: 50, color: 'a1', caps: i === 0 ? false : true });
      });
    });
    c.part('link:hk', function () { L.link(S, boxes[0], boxes[1], { color: 'a2' }); });
    c.part('link:rk', function () { L.link(S, boxes[2], boxes[1], { color: 'a1' }); });
  }

  F.film({ id: 'tcells', name: 'Three T cells, one team', voice: 'af_heart', shots: [
    { id: 'title', card: true, say: 'Three kinds of T cell look alike, so how do they differ?',
      draw: function (S) { F.look.card(S, ['Three T cells,', 'one team']); } },

    { id: 'trio-a', scene: 'trio', draw: trio, beats: [
      { say: 'Your blood carries three kinds of T cell, and they look alike.', show: 'cell', focus: 'cell', cam: 'wide' },
      { say: 'Each is a round cell, filled mostly by its nucleus.', focus: 'cell:1', cam: { on: 'cell:1', z: 1.45 } } ] },
    { id: 'trio-b', scene: 'trio', draw: trio, beats: [
      { say: 'Yet one is a helper, one a killer, one a brake.', show: 'name', focus: ['cell', 'name'], cam: 'wide' },
      { say: 'The difference hides in a small grip on the surface.', show: 'lens', focus: 'lens' },
      { say: 'The helper wears a stalk of four beads.', focus: 'lens:0' },
      { say: 'The killer wears two short stalks with knobs.', focus: 'lens:1' },
      { say: 'The regulator has four beads too, plus little cups.', focus: 'lens:2', pause: 0.6 } ] },

    { id: 'wrong-a', scene: 'wrong', draw: mWrong, beats: [
      { say: 'Here is a cell that a virus has got into.', show: ['host', 'name:host'], focus: 'host', cam: 'wide' },
      { say: 'A sensible guess: any T cell will kill it.', show: ['tc', 'name:tc'], focus: 'tc' } ] },
    { id: 'wrong-b', scene: 'wrong', draw: mWrong, beats: [
      { say: 'Push the helper up against it.', set: { dock: { to: 1, over: 1.8 } }, focus: ['tc', 'host'] },
      { say: 'It touches, but nothing grips, and it drifts away.', set: { dock: { to: 0.45, over: 1.8, after: 0.4 } }, focus: 'tc', cam: { on: 'tc', z: 1.4 } },
      { say: 'The infected cell lives on, so not every T cell kills.', focus: 'host', cam: 'wide', pause: 0.6 } ] },

    { id: 'lock-a', scene: 'lock', draw: mLock, beats: [
      { say: 'Now bring in the killer instead.', show: ['host', 'tc', 'name'], focus: 'tc', cam: 'wide' },
      { say: 'It moves up against the same infected cell.', set: { dock: { to: 0.9, over: 1.8 } }, focus: ['tc', 'host'] } ] },
    { id: 'lock-b', scene: 'lock', draw: mLock, beats: [
      { say: 'Look closely at the spot where they meet.', show: 'lens', focus: 'lens', hide: 'name' },
      { say: 'The infected cell holds up virus scraps in little cups.', focus: 'lens', cam: { on: 'lens', z: 1.3 } },
      { say: 'The books call that cup MHC.', show: 'term:mhc', focus: ['lens', 'term:mhc'], cam: 'wide', pause: 0.4 } ] },
    { id: 'lock-c', scene: 'lock', draw: mLock, beats: [
      { say: 'The killer\'s receptor fits the scrap like a key,', set: { dock: { to: 1, over: 1.4 } }, focus: 'lens' },
      { say: 'and its knobbed stalks swing over and clamp the cup.', set: { clamp: { to: 1, over: 1.6 } }, focus: 'lens' },
      { say: 'That clamp is CD eight, the killer\'s badge.', show: 'term:cd8', hide: 'term:mhc', focus: ['lens', 'term:cd8'], pause: 0.6 } ] },

    { id: 'help-a', scene: 'help', draw: mHelp, beats: [
      { say: 'The helper reads scraps on a different cell, a scout.', show: ['host', 'name:host'], focus: 'host', cam: 'wide' },
      { say: 'Scouts hold virus scraps up on cups with two legs.', focus: 'host', cam: { on: 'host', z: 1.5 } } ] },
    { id: 'help-b', scene: 'help', draw: mHelp, beats: [
      { say: 'The helper moves in and locks on.', show: ['tc', 'name:tc'], set: { dock: { to: 1, over: 2 } }, focus: ['tc', 'host'], cam: 'wide' },
      { say: 'Its four beads fold over and clamp the two-legged cup.', show: 'lens', hide: 'name', set: { clamp: { to: 1, over: 1.6, after: 0.6 } }, focus: 'lens' },
      { say: 'That stalk is CD four, the helper\'s badge.', show: 'term:cd4', focus: ['lens', 'term:cd4'], pause: 0.6 } ] },

    { id: 'signal', scene: 'pool', draw: pool, beats: [
      { say: 'Locked on, the helper sits near a killer.', show: ['cell:helper', 'cell:killer', 'name:helper', 'name:killer'], focus: ['cell:helper', 'cell:killer'], cam: 'wide' },
      { say: 'It pours out signal molecules that drift to the killer.', show: 'il2', focus: ['il2', 'cell:killer'] },
      { say: 'Books call such signals cytokines; this one is I L two.', show: 'term:cyto', focus: ['il2', 'term:cyto'], pause: 0.4 } ] },
    { id: 'split', scene: 'pool', draw: pool, beats: [
      { say: 'Each dose tells the killer to split in two.', hide: 'term:cyto', set: { gen: { to: 1, over: 1.6 } }, focus: 'cell:killer' },
      { say: 'Guess: after ' + words(fmt(ROUNDS, 0)) + ' rounds, how many killers?', focus: 'cell:killer', pause: 1.6 },
      { say: W_STEPS[0] + ', then ' + W_STEPS[1] + ', then ' + W_STEPS[2] + ', then ' + W_STEPS[3] + '.', show: 'count',
        set: { gen: { to: ROUNDS, over: 3.4, as: 'linear' } }, focus: ['cell:killer', 'count'] },
      { say: words(fmt(KILLERS, 0)) + ' killers have grown from one.', focus: 'count', pause: 0.8 } ] },

    { id: 'kill-a', scene: 'kill', draw: mLock, beats: [
      { say: 'Back at the infection, each killer docks on a target.', show: ['host', 'tc', 'name'], set: { dock: { to: 1, over: 2, after: 0.4 } }, focus: ['tc', 'host'], cam: 'wide' },
      { say: 'Inside it, packets of poison slide to the contact.', hide: 'name', set: { gran: { to: 1, over: 1.8 } }, focus: 'tc', cam: { on: 'tc', z: 1.6 } } ] },
    { id: 'kill-b', scene: 'kill', draw: mLock, beats: [
      { say: 'Then it fires them across the narrow gap.', show: 'lens', set: { fire: { to: 1, over: 1.2, after: 0.5 } }, focus: 'lens', cam: 'wide' },
      { say: 'They punch holes in the infected cell\'s skin.', set: { pore: { to: 1, over: 1.6 } }, focus: 'lens', cam: { on: 'lens', z: 1.3 } },
      { say: 'The hole punching protein is called perforin.', show: 'term:perf', focus: ['lens', 'term:perf'], cam: 'wide', pause: 0.5 } ] },
    { id: 'kill-c', scene: 'kill', draw: mLock, beats: [
      { say: 'Poison slips in through the holes, and the cell self-destructs.', hide: ['lens', 'term:perf'], set: { die: { to: 0.5, over: 2 } }, focus: 'host' },
      { say: 'It shrinks and falls apart, virus and all.', set: { die: { to: 1, over: 2 } }, focus: 'host', cam: { on: 'host', z: 1.4 }, pause: 0.6 } ] },

    { id: 'brake-a', scene: 'brake', draw: pool2, beats: [
      { say: 'Once the virus is cleared, the fight must stop.', show: ['cell:helper', 'cell:killer', 'il2', 'name:helper', 'name:killer'], focus: ['cell:killer', 'il2'], cam: 'wide' },
      { say: 'That is the third cell\'s job.', show: ['cell:treg', 'name:treg'], focus: ['cell:treg', 'name:treg'] },
      { say: 'The books call it a regulatory T cell.', show: 'term:treg', hide: 'name:treg', focus: ['cell:treg', 'term:treg'] } ] },
    { id: 'brake-b', scene: 'brake', draw: pool2, beats: [
      { say: 'Its little cups grab I L two as it passes.', set: { brake: { to: 1, over: 2.4, as: 'ease' } }, focus: ['il2', 'cell:treg'] },
      { say: 'Starved of it, most of the killers die back.', show: 'count', hide: 'term:treg', set: { calm: { to: 1, over: 2.4 } }, focus: ['cell:killer', 'count'], pause: 0.6 } ] },

    { id: 'roles', scene: 'roles', draw: roles, beats: [
      { say: 'In a textbook, the helper is CD four positive.', show: 'h', focus: 'h', cam: 'wide' },
      { say: 'Its I L two calls up more killers.', show: 'link:hk', focus: ['h', 'link:hk'], cam: { on: ['h', 'link:hk'], fit: 0.75 } },
      { say: 'The killer is CD eight positive, and fires perforin.', show: 'k', focus: 'k', cam: 'wide' },
      { say: 'The regulator is CD four, and CD twenty five, positive.', show: 'r', focus: 'r' },
      { say: 'Twenty five is its I L two catcher, the brake.', show: 'link:rk', focus: ['r', 'link:rk'], pause: 0.6 } ] },

    { id: 'auto-a', scene: 'auto', draw: mAuto, beats: [
      { say: 'Now take the brake away.', show: ['host', 'name:host'], focus: 'host', cam: 'wide' },
      { say: 'This healthy cell holds up scraps of your own body.', focus: 'host', cam: { on: 'host', z: 1.5 } },
      { say: 'An unchecked killer can lock on anyway, and fire.', show: ['tc', 'name:tc'], set: { dock: { to: 1, over: 1.8 }, pore: { to: 1, over: 1.4, after: 1.6 } }, focus: ['tc', 'host'], cam: 'wide' },
      { say: 'That is autoimmune disease, like type one diabetes.', set: { die: { to: 1, over: 2.4 } }, focus: 'host', pause: 0.6 } ] },
    { id: 'nohelp', scene: 'nohelp', draw: pool, beats: [
      { say: 'Or take the helpers away, as H I V does.', show: ['cell:helper', 'cell:killer', 'name:killer'], set: { gone: { to: 1, over: 2, after: 0.8 } }, focus: ['cell:helper', 'cell:killer'], cam: 'wide' },
      { say: 'No signal comes, so the killer stays just one.', show: 'count', focus: ['cell:killer', 'count'], pause: 0.8 } ] },

    { id: 'recap', scene: 'trio', draw: trio, beats: [
      { say: 'So, three look-alike cells with three jobs.', show: ['cell', 'name'], focus: ['cell', 'name'], cam: 'wide' },
      { say: 'The helper calls up more killers.', show: 'job:0', focus: ['cell:0', 'job:0'] },
      { say: 'The killer punches holes in infected cells.', show: 'job:1', focus: ['cell:1', 'job:1'] },
      { say: 'The regulator soaks up the call, and the fight stops.', show: 'job:2', focus: ['cell:2', 'job:2'], pause: 0.8 } ] },

    { id: 'end', card: true, say: 'Helper, killer, regulator: one team.', draw: function (S) { F.look.card(S, ['Help, kill,', 'brake']); } }
  ] });
})();
