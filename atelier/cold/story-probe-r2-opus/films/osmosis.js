/*
question:  Why does water cross a semipermeable membrane toward the side with more solute, and what stops the net flow?
hook:      A crisp cucumber slice left in very salty water goes soft and bends (learner anchor). Open on it, return to it as the second case.
trap:      Learner thinks salt pulls water across like a magnet (profile confusion). On screen: no arrow ever comes from the salt;
           salt only takes up hits at the holes, and swapping salt for neutral beads of the same size gives the same count.
rungs:     molecules in random motion (2: one-beat recall) -> solute (0: own scene, grain breaks apart)
           -> concentration (1: three calm beats, counted in a window of 12) -> semipermeable membrane (0: own scene, water passes, salt bounces)
           -> osmosis as a net count (built on the toy) -> osmotic pressure (0: own scene, rising column adds hits until counts match).
toy:       Tube split by a membrane. Each side sends N = 12 hits to the holes per moment. Pure side: 12 water.
           Salty side: 4 salt in every 12 -> 8 water. Net 12 - 8 = 4 to the salty side.
           Each extra cm of height on the salty side adds 1 hit: h = 3 -> 15 hits, 5 salt, 10 water, net 2;
           h = 6 -> 18 hits, 6 salt, 12 water, net 0 (balance); h = 9 -> 21 hits, 7 salt, 14 water, net 2 backwards.
           Cucumber cell: 1 solute in 12 (11 water) vs bowl 4 in 12 (8 water): net 3 out. Plain water bowl: 12 in vs 11 out: net 1 in.
picture:   The U-tube with a dotted membrane, a hit counter on each side, and the salty column standing taller.
chain:     molecules jiggle (dots jitter) -> hit the holes (counter ticks) -> salt hits bounce back (salt dot rebounds)
           -> fewer water crosses from the salty side (smaller left-going stack) -> net water piles up (salty level rises)
           -> taller column presses harder (press arrows grow) -> more hits on salty side (counter climbs 15, 18)
           -> water counts match (two stacks equal) -> net flow stops (level holds).
moments:   cucumber bends; grain breaks into particles; salt dot bounces off a hole; two crossing stacks 12 vs 8;
           column climbs while the hit counter climbs with it; stacks meet at 12 = 12; flow turns backward at 9 cm.
terms:     solute = the stuff that dissolves; concentration = solute particles per window of solution;
           semipermeable membrane = sheet that lets small particles through and blocks big ones;
           osmosis = net flow of water through it toward more solute; osmotic pressure (pi) = the push that stops that net flow.
breaks:    Push past 6 cm (9 cm): flow runs backward (how some machines make drinking water).
           Holes wide enough for salt: salt spreads to 2 in 12 each side, no net flow, no pressure builds.
remember:  Water crosses both ways at random; salt only blocks some hits, so water gathers on the salty side until extra pressure evens the count.
model note: hit counting is a simple collision picture for a beginner, not the full thermodynamic account.
*/
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words;
  function w(v) { return words(fmt(v, 0)); }
  function W(v) { var s = w(v); return s.charAt(0).toUpperCase() + s.slice(1); }

  // ---- toy numbers (all computed) ----
  var WAIT = 20;                 // minutes in the bowl
  var N = 12;                    // particles per window = hits per moment at even level
  var SALT = 4;                  // salt particles per 12 on the salty side
  var WATER = N - SALT;          // 8
  var NET0 = N - WATER;          // 4 to the salty side
  function hits(h) { return N + h; }                    // 1 extra hit per cm
  function saltHits(h) { return hits(h) * SALT / N; }   // a third of hits are salt
  function waterHits(h) { return hits(h) - saltHits(h); }
  var H_BAL = N * N / WATER - N;                        // 6 cm: waterHits = N
  var H1 = H_BAL / 2, H_OVER = H_BAL * 1.5;             // 3 cm and 9 cm
  var NET1 = N - waterHits(H1);                         // 2
  var NET_BAL = N - waterHits(H_BAL);                   // 0
  var BACK = waterHits(H_OVER) - N;                     // 2 backwards
  var CELL_SALT = 1, CELL_WATER = N - CELL_SALT;        // cucumber cell: 11 water in 12
  var OUT_CELL = CELL_WATER - WATER;                    // 3 leave the cell
  var IN_FRESH = N - CELL_WATER;                        // 1 enters from plain water
  var MIXED = SALT / 2;                                 // leaky membrane: 2 in 12 each side

  // ---- stub scenes (parts declared, drawing filled in step 4) ----
  function nop() {}
  function cucumber(S, c) {
    c.v('limp', 0);
    ['bowl', 'slice', 'salt', 'drip'].forEach(function (p) { c.part(p, nop); });
  }
  function jiggle(S, c) {
    c.v('jig', 0);
    c.part('mols', nop);
  }
  function solute(S, c) {
    c.v('split', 0);
    ['grain', 'bits', 'coat', 'term:solute', 'window', 'count', 'term:conc', 'pure'].forEach(function (p) { c.part(p, nop); });
  }
  function membrane(S, c) {
    c.v('pass', 0); c.v('bounce', 0);
    ['sheet', 'holes', 'water1', 'salt1', 'term:memb'].forEach(function (p) { c.part(p, nop); });
  }
  function tube(S, c) {
    c.v('tick', 0); c.v('bounceR', 0); c.v('flow', 0); c.v('h', 0); c.v('swap', 0); c.v('rev', 0); c.v('wide', 0);
    ['tube', 'hitsL', 'hitsR', 'stackR', 'stackL', 'term:osm', 'nopull', 'press', 'level', 'term:pres', 'piston'].forEach(function (p) { c.part(p, nop); });
  }
  function formal(S, c) {
    ['diagram', 'arrow', 'term:osm2', 'pi', 'term:pres2'].forEach(function (p) { c.part(p, nop); });
  }
  function cell(S, c) {
    c.v('shrink', 0); c.v('bend', 0);
    ['cell', 'bowlOut', 'cellCount', 'outCount', 'flowOut', 'flowIn', 'wall'].forEach(function (p) { c.part(p, nop); });
  }

  F.film({ id: 'osmosis', name: 'Why water moves toward salt', voice: 'af_heart', shots: [
    { id: 'title', card: true, say: 'Why does water move toward salt, and what makes it stop?',
      draw: function (S) { F.look.card(S, ['Why water', 'moves']); } },

    // ---- hook: cucumber ----
    { id: 'hook', scene: 'cucumber', draw: cucumber, think: 4, beats: [
      { say: 'Start with a bowl of very salty water.', show: ['bowl', 'salt'], focus: 'bowl', cam: 'wide' },
      { say: 'Drop a fresh, crisp slice of cucumber into it.', show: 'slice', focus: 'slice', pause: 'short' },
      { say: 'Wait ' + w(WAIT) + ' minutes, then lift it out. The slice is soft now, and it bends.', set: { limp: { to: 1, over: 2.2 } }, focus: 'slice', cam: { on: 'slice', fit: 0.6 }, pause: 'short' },
      { say: 'Water has left the slice for the salty bowl. Why does water travel toward the salt?', show: 'drip', focus: ['slice', 'drip'], cam: 'wide' } ] },

    // ---- recall: random motion (knows 2) ----
    { id: 'recall', scene: 'jiggle', draw: jiggle, beats: [
      { say: 'You know that water molecules never sit still. They jiggle and crash into everything near them.', show: 'mols', set: { jig: { to: 1, over: 4, as: 'linear' } }, focus: 'mols', cam: 'wide', pause: 'short' } ] },

    // ---- solute (knows 0) ----
    { id: 'dissolve', scene: 'solute', draw: solute, beats: [
      { say: 'Now drop one grain of salt into the water.', show: 'grain', focus: 'grain', cam: 'wide', pause: 'short' },
      { say: 'Watch the grain break into tiny salt particles. They spread out between the water molecules.', set: { split: { to: 1, over: 2.4 } }, show: 'bits', hide: 'grain', focus: 'bits' },
      { say: 'Each salt particle is bigger than a water molecule, because it carries a coat of water around it.', show: 'coat', focus: ['bits:0', 'coat'], cam: { on: 'bits:0', z: 1.8 }, pause: 'short' },
      { say: 'The thing that dissolves is called the solute. In this water, salt is the solute.', show: 'term:solute', hide: 'coat', focus: ['bits', 'term:solute'], cam: 'wide', pause: 'land' } ] },

    // ---- concentration (knows 1: three calm beats) ----
    { id: 'conc', scene: 'solute', draw: solute, beats: [
      { say: 'Look inside one small window of this salty water. It holds ' + w(N) + ' particles.', show: 'window', focus: 'window', cam: { on: 'window', fit: 0.6 }, pause: 'short' },
      { say: W(SALT) + ' of them are salt, and the other ' + w(WATER) + ' are water.', show: 'count', focus: ['window', 'count'], pause: 'short' },
      { say: W(SALT) + ' salt in every ' + w(N) + ' particles is the concentration. More salt in the same window means a higher concentration.', show: 'term:conc', focus: ['window', 'term:conc'], pause: 'land' },
      { say: 'Pure water has no salt in its window. All ' + w(N) + ' particles are water.', show: 'pure', focus: 'pure', cam: 'wide', pause: 'short' } ] },

    // ---- semipermeable membrane (knows 0) ----
    { id: 'sheet', scene: 'membrane', draw: membrane, beats: [
      { say: 'Now put a thin sheet between the pure water and the salt water.', show: 'sheet', focus: 'sheet', cam: 'wide', pause: 'short' },
      { say: 'The sheet has tiny holes. A water molecule fits through a hole and slips to the other side.', show: ['holes', 'water1'], set: { pass: { to: 1, over: 1.8 } }, focus: 'water1', cam: { on: 'holes', fit: 0.6 } },
      { say: 'A salt particle is too big. It hits the hole and bounces back.', show: 'salt1', set: { bounce: { to: 1, over: 1.8, as: 'spring' } }, focus: 'salt1', pause: 'short' } ] },
    { id: 'semi', scene: 'membrane', draw: membrane, beats: [
      { say: 'A sheet that lets some particles through but blocks others is called a semipermeable membrane.', show: 'term:memb', focus: ['sheet', 'term:memb'], cam: 'wide', pause: 'short' },
      { say: 'Semi means partly, and permeable means letting through. So it lets only the small ones pass.', focus: ['holes', 'term:memb'], pause: 'land' } ] },

    // ---- toy: count the hits ----
    { id: 'count', scene: 'tube', draw: tube, beats: [
      { say: 'Now the sheet sits in a tube, with pure water on the left and salt water on the right.', show: 'tube', focus: 'tube', cam: 'wide', pause: 'short' },
      { say: 'Count the molecules that hit the holes from each side in one moment. Each side makes ' + w(N) + ' hits.', show: ['hitsL', 'hitsR'], set: { tick: { to: 1, over: 2, as: 'linear' } }, focus: ['hitsL', 'hitsR'], cam: 'wide' },
      { say: 'On the pure side, all ' + w(N) + ' hits are water. So ' + w(N) + ' water molecules cross over.', show: 'stackR', focus: ['hitsL', 'stackR'], pause: 'short' },
      { say: 'On the salty side, ' + w(SALT) + ' of the ' + w(N) + ' hits are salt, and those ' + w(SALT) + ' bounce back.', set: { bounceR: { to: 1, over: 1.6, as: 'spring' } }, focus: 'hitsR', cam: { on: 'hitsR', fit: 0.6 }, pause: 'short' },
      { say: 'So only ' + w(WATER) + ' water molecules cross from the salty side.', show: 'stackL', focus: ['hitsR', 'stackL'], pause: 'short' } ] },
    { id: 'net', scene: 'tube', draw: tube, beats: [
      { say: W(N) + ' go right and ' + w(WATER) + ' come left. ' + W(N) + ' minus ' + w(WATER) + ' is ' + w(NET0) + ', so ' + w(NET0) + ' more water molecules end up on the salty side.', set: { flow: { to: 1, over: 2.4 } }, focus: ['stackR', 'stackL'], cam: 'wide', pause: 'land' },
      { say: 'This net flow of water through a membrane, toward the side with more solute, is called osmosis.', show: 'term:osm', focus: ['stackR', 'term:osm'], pause: 'land' } ] },

    // ---- the magnet confusion ----
    { id: 'magnet', scene: 'tube', draw: tube, beats: [
      { say: 'Notice what the salt does not do. It does not pull water toward it like a magnet.', show: 'nopull', focus: ['hitsR', 'nopull'], cam: { on: 'hitsR', fit: 0.6 }, pause: 'short' },
      { say: 'Salt only takes up places at the holes. Fewer water hits on that side means fewer water molecules leave it.', hide: 'nopull', focus: 'hitsR', pause: 'short' },
      { say: 'Swap the salt for plastic beads of the same size. The count stays ' + w(N) + ' against ' + w(WATER) + ', so the water moves the same way.', set: { swap: { to: 1, over: 1.6 } }, focus: ['hitsR', 'stackL'], cam: 'wide', pause: 'land' } ] },

    // ---- osmotic pressure (knows 0) ----
    { id: 'rise', scene: 'tube', draw: tube, beats: [
      { say: 'Keep counting, and water piles up on the salty side. Its level climbs above the pure side.', show: 'level', set: { h: { to: H1, over: 2.6 } }, hide: 'term:osm', focus: 'level', cam: 'wide' },
      { say: 'A taller column of water presses down harder at the bottom, near the holes.', show: 'press', focus: ['level', 'press'], pause: 'short' },
      { say: 'In this toy, every centimetre of extra height adds one more hit on the salty side.', focus: ['press', 'hitsR'], pause: 'short' },
      { say: 'At ' + w(H1) + ' centimetres there are ' + w(hits(H1)) + ' hits. ' + W(saltHits(H1)) + ' of them are salt, so ' + w(waterHits(H1)) + ' are water.', set: { tick: { to: 2, over: 2, as: 'linear' } }, focus: 'hitsR', cam: { on: 'hitsR', fit: 0.6 }, pause: 'short' },
      { say: W(N) + ' go right and ' + w(waterHits(H1)) + ' come left. ' + W(N) + ' minus ' + w(waterHits(H1)) + ' is ' + w(NET1) + ', so the net flow has shrunk.', set: { flow: { to: 2, over: 2.4 } }, focus: ['stackR', 'stackL'], cam: 'wide', pause: 'land' } ] },
    { id: 'predict', scene: 'tube', draw: tube, think: 4, beats: [
      { say: 'How tall must the salty side get before the net flow stops? Count the hits and make a guess.', focus: ['level', 'hitsR'] } ] },
    { id: 'balance', scene: 'tube', draw: tube, beats: [
      { say: 'At ' + w(H_BAL) + ' centimetres there are ' + w(hits(H_BAL)) + ' hits. ' + W(saltHits(H_BAL)) + ' are salt, so ' + w(waterHits(H_BAL)) + ' are water.', set: { h: { to: H_BAL, over: 2.4 } }, focus: ['level', 'hitsR'], pause: 'short' },
      { say: W(N) + ' go right and ' + w(waterHits(H_BAL)) + ' come left. ' + W(N) + ' minus ' + w(waterHits(H_BAL)) + ' is ' + w(NET_BAL) + ', so the net flow stops.', set: { flow: { to: 3, over: 2.4 } }, focus: ['stackR', 'stackL'], pause: 'land' },
      { say: 'Water still crosses both ways at random. The two flows are just equal now, so the level holds.', focus: ['stackR', 'stackL'], set: { tick: { to: 3, over: 3, as: 'linear' } }, pause: 'short' } ] },
    { id: 'pressure', scene: 'tube', draw: tube, beats: [
      { say: 'The extra push needed to stop the net flow is called osmotic pressure.', show: 'term:pres', focus: ['level', 'term:pres'], pause: 'land' },
      { say: 'In this toy, it is the push of ' + w(H_BAL) + ' extra centimetres of water. More solute would need a taller column.', focus: ['level', 'term:pres'], pause: 'breath' } ] },

    // ---- the field's formal picture ----
    { id: 'formal', scene: 'formal', draw: formal, beats: [
      { say: 'The textbook picture shows pure water, a salt solution, and the membrane between them.', show: 'diagram', focus: 'diagram', cam: 'wide', pause: 'short' },
      { say: 'Water moves by osmosis toward the solution with more solute.', show: ['arrow', 'term:osm2'], focus: ['arrow', 'term:osm2'], pause: 'short' },
      { say: 'The height difference that stops it shows the osmotic pressure. Its symbol is the Greek letter pi.', show: ['pi', 'term:pres2'], focus: ['pi', 'term:pres2'], cam: { on: ['pi', 'term:pres2'], fit: 0.6 }, pause: 'land' } ] },

    // ---- second case: cucumber cells ----
    { id: 'cell', scene: 'cell', draw: cell, beats: [
      { say: 'Inside the cucumber, each cell holds water with only ' + w(CELL_SALT) + ' solute particle in every ' + w(N) + '.', show: ['cell', 'cellCount'], focus: ['cell', 'cellCount'], cam: 'wide', pause: 'short' },
      { say: 'The bowl outside has ' + w(SALT) + ' salt particles in every ' + w(N) + '. The cell membrane is semipermeable, just like the sheet.', show: ['bowlOut', 'outCount'], focus: ['bowlOut', 'outCount'], pause: 'short' },
      { say: W(CELL_WATER) + ' water hits leave the cell and ' + w(WATER) + ' come in. ' + W(CELL_WATER) + ' minus ' + w(WATER) + ' is ' + w(OUT_CELL) + ', so water flows out.', show: 'flowOut', set: { shrink: { to: 1, over: 2.4 } }, focus: ['cell', 'flowOut'], pause: 'short' },
      { say: 'The cells shrink and go soft. That is why the slice bends.', set: { bend: { to: 1, over: 1.8 } }, focus: 'cell', cam: { on: 'cell', fit: 0.6 }, pause: 'land' } ] },
    { id: 'fresh', scene: 'cell', draw: cell, beats: [
      { say: 'Now put the soft slice into plain water, with no salt outside.', hide: ['flowOut', 'outCount'], focus: 'bowlOut', cam: 'wide', pause: 'short' },
      { say: W(N) + ' water hits come in and ' + w(CELL_WATER) + ' go out. ' + W(IN_FRESH) + ' more comes in each time, so the cells swell again.', show: 'flowIn', set: { shrink: { to: 0, over: 2.4 } }, focus: ['cell', 'flowIn'], pause: 'short' },
      { say: 'The stiff cell wall pushes back harder as the cell swells.', show: 'wall', focus: ['cell', 'wall'], cam: { on: 'wall', fit: 0.6 } },
      { say: 'That push grows until the two flows match. It is osmotic pressure again, and the slice is crisp.', focus: 'cell', cam: 'wide', pause: 'land' } ] },

    // ---- where it breaks ----
    { id: 'reverse', scene: 'tube', draw: tube, beats: [
      { say: 'What if you push on the salty side harder than ' + w(H_BAL) + ' centimetres of water can?', show: ['tube', 'hitsL', 'hitsR', 'stackR', 'stackL'], focus: 'hitsR', cam: 'wide', pause: 'short' },
      { say: 'At ' + w(H_OVER) + ' centimetres there are ' + w(hits(H_OVER)) + ' hits. ' + W(saltHits(H_OVER)) + ' are salt, so ' + w(waterHits(H_OVER)) + ' are water.', show: 'piston', set: { h: { to: H_OVER, over: 2.2 } }, focus: ['piston', 'hitsR'], cam: { on: ['piston', 'hitsR'], fit: 0.6 }, pause: 'short' },
      { say: W(waterHits(H_OVER)) + ' go left and ' + w(N) + ' come right. ' + W(waterHits(H_OVER)) + ' minus ' + w(N) + ' is ' + w(BACK) + ', so the flow now runs out of the salt water.', set: { rev: { to: 1, over: 1.6 } }, focus: ['stackR', 'stackL'], cam: 'wide', pause: 'land' } ] },
    { id: 'leaky', scene: 'tube', draw: tube, beats: [
      { say: 'Now widen the holes so salt can pass too. Salt spreads until each side holds ' + w(MIXED) + ' in every ' + w(N) + '.', set: { wide: { to: 1, over: 1.6 }, h: { to: 0, over: 2.4, after: 1.6 } }, hide: 'piston', focus: ['hitsL', 'hitsR'], cam: 'wide', pause: 'short' },
      { say: 'The counts match, so nothing builds up. Osmosis needs a membrane that blocks the solute.', set: { tick: { to: 4, over: 2.4, as: 'linear' } }, focus: 'tube', pause: 'land' } ] },

    { id: 'end', card: true, say: 'Salt does not pull water. It only blocks some hits, so water gathers on its side until pressure evens the count.',
      draw: function (S) { F.look.card(S, ['Count', 'the hits']); } }
  ] });
})();
