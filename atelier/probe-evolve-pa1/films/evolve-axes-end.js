(function () {
  /* Old default for comparison: x name prints right of box.r (at: 'end') on a box whose right edge is 1700. */
  var F = window.Fable, G = F.geo;
  F.film({
    id: 'evolve-axes-end', name: 'Axis End Default',
    shots: [
      { id: 'card', card: true, say: 'Axis end check.', draw: function (S) { F.look.card(S, ['Axis', 'end']); } },
      { id: 'end', scene: 's1', draw: function (S, c) {
        var L = F.look, box = G.box(200, 240, 1500, 580);
        var sc = L.axes(S, box, { measure: true, x: { dom: [0, 10] }, y: { dom: [0, 10] } });
        c.part('axes', function () {
          L.axes(S, box, { x: { dom: [0, 10], ticks: [0, 5, 10], label: 'time in months' }, y: { dom: [0, 10], ticks: [0, 5, 10], label: 'count' } });
        });
        c.part('bars', function () {
          [4.5, 7.9, 5.9].forEach(function (v, k) {
            var x0 = sc.sx(2 + 3 * k), x1 = sc.sx(3.6 + 3 * k);
            L.block(S, x0, sc.sy(v), x1 - x0, sc.sy(0) - sc.sy(v), { color: k === 1 ? 'a1' : 'a2', seed: 'b' + k });
          });
        });
      }, beats: [
        { say: 'A wide chart with the label at the end.', show: ['axes', 'bars'], focus: ['axes', 'bars'], cam: 'wide' }
      ] }
    ]
  });
})();
