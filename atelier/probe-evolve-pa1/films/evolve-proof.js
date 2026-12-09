(function () {
  /* Proof film for fable/evolve-kit-fixes: one shot per visual or motion fix. */
  var F = window.Fable, G = F.geo;

  function drawChart(S, c, box, xAt) {
    var L = F.look, xOpt = { dom: [0, 10], ticks: [0, 5, 10], label: 'time in months' };
    if (xAt) xOpt.at = xAt;
    var sc = L.axes(S, box, { measure: true, x: { dom: [0, 10] }, y: { dom: [0, 10] } });
    var vals = [4.5, 7.9, 5.9];
    c.part('axes', function () {
      L.axes(S, box, { x: xOpt, y: { dom: [0, 10], ticks: [0, 5, 10], label: 'count' } });
    });
    c.part('bars', function () {
      vals.forEach(function (v, k) {
        var x0 = sc.sx(2 + 3 * k), x1 = sc.sx(3.6 + 3 * k);
        L.block(S, x0, sc.sy(v), x1 - x0, sc.sy(0) - sc.sy(v), { color: k === 1 ? 'a1' : 'a2', seed: 'b' + k });
      });
    });
  }

  function drawTower(S, pose) {
    var L = F.look;
    return L.figure(S, 'tower', pose, function (P) {
      var body = P(G.rect(-60, -310, 120, 620, 20));
      L.path(S, body, { fill: 'a1', stroke: false });
      L.within(S, body, function () {
        L.path(S, P([[-60, -140], [60, -140]]), { color: 'a2', w: P.len(8) });
        L.texture(S, body, 'grain', { angle: 90, color: 'paper' });
      });
      L.texture(S, body, 'hatch', { angle: 30, color: 'a2' });
    });
  }

  var BOX_A = G.box(220, 260, 420, 420);
  var BOX_B = G.box(1220, 340, 260, 260);
  function carryScene(S, c) {
    var L = F.look;
    var cr = c.carry(BOX_A, BOX_B);
    c.part('slot', function () {
      L.block(S, BOX_B.x, BOX_B.y, BOX_B.w, BOX_B.h, { color: 'a2', tone: 0.14, seed: 'tb' });
      L.label(S, 'slot', BOX_B.cx, BOX_B.b + 46, { size: 44 });
    });
    c.part('sample', function () {
      L.block(S, cr.x, cr.y, cr.w, cr.h, { color: 'a1', tone: 0.9, seed: 'hb' });
      L.label(S, 'sample', cr.cx, cr.cy, { size: 46, color: 'ink' });
    });
    c.part('note', function () {
      L.chip(S, 'shot two stays landed', 560, 540, { color: 'a2', size: 52 });
    });
  }

  var share = (84 / 100).toFixed(2);
  function numScene(S, c) {
    var L = F.look;
    c.part('tile', function () {
      L.block(S, 610, 320, 700, 440, { color: 'a2', tone: 1, seed: 'nb' });
      L.num(S, share, 960, 540, { size: 180, color: 'paper', on: 'a2' });
    });
  }

  F.film({
    id: 'evolve-proof', name: 'Evolve Kit Fixes Proof', theme: 'day',
    allow: ['filmSize', 'tooSmall', 'offCentre', 'noLean'],
    shots: [
      { id: 'card', card: true, say: 'Chi-square test.', draw: function (S) { F.look.card(S, ['Chi-square', 'test'], { size: 220 }); } },
      { id: 'under', scene: 's_under', draw: function (S, c) { drawChart(S, c, G.box(200, 240, 1500, 580), 'under'); }, beats: [
        { say: 'A wide chart puts the time label under its axis.', show: ['axes', 'bars'], focus: ['axes', 'bars'], cam: 'wide' }
      ] },
      { id: 'taste_axis', scene: 's_taste', draw: function (S, c) { drawChart(S, c, G.box(260, 240, 1200, 580)); }, beats: [
        { say: 'Three bars on their axes.', show: ['axes', 'bars'], focus: ['axes', 'bars'], cam: 'wide' },
        { say: 'Lean in; the dim axis runs off.', focus: 'bars', cam: { on: 'bars', z: 1.5 } }
      ] },
      { id: 'lens', scene: 's_lens', draw: function (S, c) {
        var L = F.look, pose = { x: 560, y: 570, k: 1, turn: 0 };
        c.part('tower', function () { drawTower(S, pose); });
        c.part('lens', function () {
          L.lens(S, { at: [560, 420], r: 30, to: [1260, 520], R: 250, w: 8 }, function (Z) { drawTower(S, Z.pose(pose)); });
        });
      }, beats: [
        { say: 'One tall tower and its lens.', show: ['tower', 'lens'], focus: 'lens', cam: 'wide' },
        { say: 'The camera settles on the lens, centred.', focus: 'lens', cam: { on: 'lens', z: 1.35 } }
      ] },
      { id: 'carry_s1', scene: 's_carry', draw: carryScene, beats: [
        { say: 'It glides into its slot.', show: ['slot', 'sample'], focus: 'sample', cam: 'wide' }
      ] },
      { id: 'carry_s2', scene: 's_carry', draw: carryScene, beats: [
        { say: 'Next shot: it stays put.', show: 'note', focus: ['note', 'sample'], cam: 'wide' }
      ] },
      { id: 'num', scene: 's_num', draw: numScene, beats: [
        { say: 'Zero point eight four, cut out of the violet block.', show: 'tile', focus: 'tile', cam: 'wide' }
      ] }
    ]
  });
})();
