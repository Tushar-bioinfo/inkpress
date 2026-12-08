/* __ID__ — __TITLE__. A Fable film (written by `fable new`; see AUTHOR.md).

   BRIEF (AUTHOR.md section 2): question, hook, trap, rungs, toy, picture, chain, moments, terms, breaks, matters, remember:
   one line each. chain = the cause as verbs, each beside what on screen does it.
   This scaffold: card · bar (a whole bar, its length, cut in half) · end card.

   Run: fable plan __ID__ -> fable check __ID__ (read sheets) -> fable strip __ID__ --moving -> fable-critic -> fable build __ID__ */
(function () {
  var F = Fable;

  /* ---------------------------------------------------------------- NUMBERS: compute them here, never type a result */
  var WHOLE = 8, HALF = WHOLE / 2;                      /* the toy example */
  var U = 120, BAR = { x: 960 - WHOLE * U / 2, y: 470, w: WHOLE * U, h: 200 };   /* one unit = 120 px */
  var fmt = F.kit.fmt, words = F.kit.words;             /* fmt(v, d) = the number as shown; words(...) = the same number as spoken */

  /* ---------------------------------------------------------------- SCENES: one draw function per scene */
  /* Every c.part is called every frame, in the same order, with no `if` around it: the beats decide what is
     visible (show / hide), what is lit (focus), where the camera is (cam) and the scene numbers (set -> c.v). */
  function bar(S, c) {
    var L = F.look, v = c.v('v', WHOLE);                /* eases to each `set: { v }` */
    c.part('bar', function (q) {                        /* q runs 0 -> 1 when the part first shows: it grows */
      L.block(S, BAR.x, BAR.y, v * U * q, BAR.h, { color: 'a2', seed: 'kept' });
      if (v < WHOLE - 0.01) L.block(S, BAR.x + v * U, BAR.y, (WHOLE - v) * U, BAR.h, { color: 'a2', tone: 0.3, seed: 'gone' });   /* tone < 1 = clean ink wash */
    }, { dur: 0.9 });
    c.part('num', function () { L.num(S, fmt(v, 0), 960, 250, { size: 220 }); });
    c.part('cut', function (q) {
      var x = BAR.x + HALF * U;
      L.line(S, x, BAR.y - 40, x, BAR.y - 40 + (BAR.h + 80) * q, { color: 'a1', w: 'data', seed: 'cut' });
      L.tag(S, 'half', x, BAR.y + BAR.h + 80);
    }, { dur: 0.6 });
  }
  /* a card: 1 to 3 short lines, <= 5 words; three lines fill the frame (one short line is too small for the lint) */
  function card(lines) { return function (S) { F.look.card(S, lines); }; }

  /* ---------------------------------------------------------------- SHOTS AND BEATS: one atomic visual step per beat, connected voice */
  F.film({
    id: '__ID__', name: '__TITLE__', theme: 'day', voice: 'af_heart',   /* optional series keys: series, part, use (AUTHOR.md §3) */
    shots: [
      { id: 'card', card: true, say: 'When we split a whole object cleanly in half, how much stays on each side?', draw: card(['What is', 'half of', 'a whole?']) },
      { id: 'bar', scene: 'bar', draw: bar, beats: [
        { say: 'Begin with one solid violet bar resting flat across the middle of the stage.', show: 'bar', focus: 'bar' },
        { say: 'That whole bar measures ' + words(fmt(WHOLE, 0)) + ' equal units from its left edge to its right edge.', show: 'num', focus: 'num', cam: { on: 'num', fit: 0.6 } },   /* lean */
        { say: 'Now cut right through the center, and ' + words(fmt(HALF, 0)) + ' units remain on the lit side.', show: 'cut', focus: ['bar', 'cut'],
          set: { v: HALF, over: 1.2 }, cam: 'wide', pause: 'land' } ] },                                         /* back */
      { id: 'end', card: true, say: 'Taking half splits a whole into two equal parts so you can share or scale cleanly.', draw: card(['Half is', 'two even', 'parts']) }
    ]
  });
})();
