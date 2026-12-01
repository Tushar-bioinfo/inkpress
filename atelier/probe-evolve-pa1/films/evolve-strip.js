(function () {
  /* strip --moving proof: the only c.now motion sits in a short beat; the sibling shot only fades a part in. */
  var F = window.Fable;
  F.film({
    id: 'evolve-strip', name: 'Short Beat Motion',
    allow: ['firstCard', 'filmSize', 'tooSmall', 'offCentre', 'noLean'],
    shots: [
      { id: 'card', card: true, say: 'Short beat strip check.', draw: function (S) { F.look.card(S, ['Short', 'motion']); } },
      { id: 'shortnow', scene: 's1', draw: function (S, c) {
        var L = F.look;
        c.part('base', function () { L.block(S, 300, 340, 300, 300, { color: 'a2', seed: 'b' }); });
        c.part('flow', function () { L.flow(S, [[[720, 540], [1600, 540]]], { t: c.now, speed: 240, color: 'a1' }); });
      }, beats: [
        { say: 'Here is the base shape.', show: 'base', focus: 'base' },
        { say: 'Go.', pause: 0.16, show: 'flow', focus: 'flow' },
        { say: 'Now the picture stays still.', hide: 'flow', focus: 'base' }
      ] },
      { id: 'shortfade', scene: 's2', draw: function (S, c) {
        var L = F.look;
        c.part('base', function () { L.block(S, 300, 340, 300, 300, { color: 'a2', seed: 'b' }); });
        c.part('fade', function () { L.block(S, 920, 340, 300, 300, { color: 'a1', seed: 'f' }); });
      }, beats: [
        { say: 'Here is the base shape.', show: 'base', focus: 'base' },
        { say: 'Go.', pause: 0.16, show: 'fade', focus: 'fade' },
        { say: 'Now the picture stays still.', hide: 'fade', focus: 'base' }
      ] }
    ]
  });
})();
