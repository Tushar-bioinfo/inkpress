/*
question:  "The window was broken." Who broke it? What is this kind of sentence, and what does it leave out?
wrong:     "any sentence with was is passive": The cake was eaten (passive) vs The cake was sweet (not passive);
           same was, nobody acted, the guess fails on screen.
toy:       Sam broke the window (4 words) -> The window was broken by Sam (6) -> The window was broken (4).
           Same length as the plain sentence, and the doer is gone.
picture:   word tiles that fly: doer Sam (pink) slides from the front to the back behind "by", then drops off.
terms:     active voice (doer first), passive voice (thing first), agent (the doer after by),
           past participle (the done form: broken, made, eaten).  Rule: be + V_en.
breaks:    The window got broken: no be at all, still passive (the zombie test catches it).
remember:  Passive puts the thing done to first and lets the doer slip off the end, so ask: by whom?
inks:      pink = the doer / look here; violet = everything else.
*/
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words;
  var SZ = 76, TH = 160, GAP = 30, Y = 540;

  // the toy, as token lists; counts are computed from them
  var ACT = ['sam', 'verb', 'the', 'win'];
  var PAS = ['the', 'win', 'was', 'verb', 'by', 'sam'];
  var SHORT = ['the', 'win', 'was', 'verb'];
  var N_ACT = ACT.length, N_SHORT = SHORT.length;
  function K(list) { return list.map(function (k) { return 'w:' + k; }); }
  var ACTK = K(ACT), PASK = K(PAS), SHORTK = K(SHORT);

  function tw(S, text, sz) { return S.measure(text, { role: 'label', size: sz || SZ }).w + 70; }
  function rowXs(ws, cx) {
    var tot = ws.reduce(function (a, b) { return a + b; }, 0) + GAP * (ws.length - 1), x = cx - tot / 2;
    return ws.map(function (w) { var c = x + w / 2; x += w + GAP; return c; });
  }
  function tile(S, text, x, y, w, color, sz) {
    return F.look.chip(S, text, x, y, { w: w, h: sz ? TH * sz / SZ : TH, size: sz || SZ, caps: false, color: color || 'a2' });
  }

  // ---------- scene: the sentence that flips ----------
  function sent(S, c) {
    var L = F.look, mr = c.v('m', 0), m = F.filmEase(mr), d = F.filmEase(c.v('d', 0));
    var txt = { sam: 'Sam', verb: mr > 0.5 ? 'broken' : 'broke', the: mr > 0.5 ? 'The' : 'the', win: 'window', was: 'was', by: 'by' };
    var wide = { sam: 'Sam', verb: 'broken', the: 'The', win: 'window', was: 'was', by: 'by' };
    var W = {}; Object.keys(wide).forEach(function (k) { W[k] = tw(S, wide[k]); });
    function at(order) { var xs = rowXs(order.map(function (k) { return W[k]; }), 960), o = {}; order.forEach(function (k, i) { o[k] = xs[i]; }); return o; }
    var A = at(ACT), P = at(PAS), Sh = at(SHORT);
    var arc = { sam: 1, the: -1, win: -1, verb: 0, was: 0, by: 0 };
    function pos(k) {
      var xa = A[k] !== undefined ? A[k] : P[k], xp = P[k], xs = Sh[k] !== undefined ? Sh[k] : P[k];
      var x = xa + (xp - xa) * m + (xs - xp) * d;
      var y = Y + Math.sin(Math.PI * m) * 190 * arc[k];
      if (k === 'was' || k === 'by') y = Y - (1 - m) * 240;
      return [x, y];
    }
    c.part('role:doer', function () { L.tag(S, 'doer', A.sam, Y + 165); });
    c.part('role:thing', function () { L.tag(S, 'done to', (A.the + A.win) / 2, Y + 165); });
    ['sam', 'verb', 'the', 'win', 'was', 'by'].forEach(function (k) {
      c.part('w:' + k, function () { var p = pos(k); tile(S, txt[k], p[0], p[1], W[k], k === 'sam' ? 'a1' : 'a2'); });
    });
    c.part('term:act', function () { L.term(S, 'active voice', 960, 300); });
    c.part('term:pas', function () { L.term(S, 'passive voice', 960, 300); });
    c.part('term:agent', function () { L.term(S, 'agent', (P.by + P.sam) / 2, Y + 180); });
  }

  // ---------- scene: count the words ----------
  var TOP = [['sam', 'Sam'], ['broke', 'broke'], ['the', 'the'], ['win', 'window']];
  var BOT = [['the', 'The'], ['win', 'window'], ['was', 'was'], ['broken', 'broken']];
  function count(S, c) {
    var L = F.look, Y1 = 410, Y2 = 710;
    var CS = 64, wt = TOP.map(function (t) { return tw(S, t[1], CS); }), wb = BOT.map(function (t) { return tw(S, t[1], CS); });
    var slot = tw(S, 'Sam', CS);
    var rowB = wb.reduce(function (a, b) { return a + b; }, 0) + GAP * BOT.length + slot;
    var X0 = (1920 - (rowB + 100 + 140)) / 2, NX = X0 + rowB + 100 + 70;
    function xs(ws) { var x = X0; return ws.map(function (w) { var cc = x + w / 2; x += w + GAP; return cc; }); }
    var xt = xs(wt), xb = xs(wb), slotX = xb[xb.length - 1] + wb[wb.length - 1] / 2 + GAP + slot / 2;
    function row(name, toks, ws, xx, y, n) {
      toks.forEach(function (t, i) {
        c.part(name + ':' + t[0], function () { tile(S, t[1], xx[i], y, ws[i], t[0] === 'sam' ? 'a1' : 'a2', CS); });
      });
      c.part(name + ':n', function (q) {
        for (var i = 0; i < n; i++) if (q * n > i) L.disc(S, xx[i], y + 120, 14, { color: 'a1' });
        L.num(S, fmt(Math.round(n * q), 0), NX, y, { size: 220, anchor: 'middle' });
      }, { dur: 1.2 });
    }
    row('top', TOP, wt, xt, Y1, N_ACT);
    row('bot', BOT, wb, xb, Y2, N_SHORT);
    c.part('gap', function () { L.chip(S, '?', slotX, Y2, { w: slot, h: TH * CS / SZ, size: 90, color: 'a1', tone: 0.35, caps: false }); });
  }

  // ---------- scene: the "was" guess ----------
  var R1 = ['The', 'cake', 'was', 'eaten'], R2 = ['The', 'cake', 'was', 'sweet'];
  function guess(S, c) {
    var L = F.look, Y1 = 380, Y2 = 700, CX = 760;
    function wsOf(r) { return r.map(function (t) { return tw(S, t); }); }
    var w1 = wsOf(R1), w2 = wsOf(R2), x1 = rowXs(w1, CX), x2 = rowXs(w2, CX);
    var right = Math.max(x1[3] + w1[3] / 2, x2[3] + w2[3] / 2) + 70;
    c.part('mk:1', function () { L.under(S, { x: x1[2] - w1[2] / 2, y: Y1 - TH / 2, w: w1[2], h: TH + 24, cx: x1[2], cy: Y1, r: x1[2] + w1[2] / 2, b: Y1 + TH / 2 + 24 }); });
    c.part('mk:2', function () { L.under(S, { x: x2[2] - w2[2] / 2, y: Y2 - TH / 2, w: w2[2], h: TH + 24, cx: x2[2], cy: Y2, r: x2[2] + w2[2] / 2, b: Y2 + TH / 2 + 24 }); });
    R1.forEach(function (t, i) { c.part('r1:' + t.toLowerCase(), function () { tile(S, t, x1[i], Y1, w1[i]); }); });
    R2.forEach(function (t, i) { c.part('r2:' + t.toLowerCase(), function () { tile(S, t, x2[i], Y2, w2[i]); }); });
    c.part('v:1', function () { L.label(S, 'passive', right, Y1, { size: 60, anchor: 'start' }); });
    c.part('v:2', function () { L.label(S, 'not passive', right, Y2, { size: 60, anchor: 'start' }); });
  }

  // ---------- scene: the rule, be + V_en ----------
  var EX = [['was', 'broken'], ['were', 'made'], ['is', 'eaten']];
  function rule(S, c) {
    var L = F.look, row = L.eqRow(S, ['\\text{be}', '+', 'V_{en}'], 960, 560, { size: 140, gap: 90 });
    var ex = EX[Math.min(EX.length - 1, Math.floor(c.v('ex', 0) + 0.01))];
    var bx = row[0].box, vx = row[2].box;
    c.part('eq:be', function () { row[0].draw(); });
    c.part('eq:plus', function () { row[1].draw(); });
    c.part('eq:v', function () { row[2].draw(); });
    c.part('pic:be', function () {
      tile(S, ex[0], bx.cx, 310, tw(S, 'were'));
      L.label(S, 'helper', bx.cx, 790, { size: 56 });
    });
    c.part('pic:v', function () { tile(S, ex[1], vx.cx, 310, tw(S, 'broken')); });
    c.part('term', function () { L.term(S, 'past participle', vx.cx, 790); });
  }

  // ---------- scene: mistakes were made ----------
  var MS = ['Mistakes', 'were', 'made'];
  function mist(S, c) {
    var L = F.look, ws = MS.map(function (t) { return tw(S, t); }), wby = tw(S, 'by'), wz = tw(S, 'zombies');
    var xs = rowXs(ws.concat([wby, wz]), 960);
    var slotX = (xs[3] - wby / 2 + xs[4] + wz / 2) / 2, slotW = wby + GAP + wz;
    MS.forEach(function (t, i) { c.part('s:' + i, function () { tile(S, t, xs[i], Y, ws[i]); }); });
    c.part('gap', function () { L.chip(S, '?', slotX, Y, { w: slotW, h: TH, size: 90, color: 'a1', tone: 0.35, caps: false }); });
    c.part('z:by', function (q) { tile(S, 'by', xs[3], Y - (1 - F.filmEase(q)) * 200, wby, 'a1'); }, { dur: 0.6 });
    c.part('z:zom', function (q) { tile(S, 'zombies', xs[4], Y - (1 - F.filmEase(q)) * 200, wz, 'a1'); }, { dur: 0.8 });
  }

  // ---------- scene: the window got broken (the break) ----------
  var GT = [['the', 'The'], ['win', 'window'], ['got', 'got'], ['broken', 'broken']];
  function got(S, c) {
    var L = F.look, g = F.filmEase(c.v('g', 0));
    var ws = GT.map(function (t) { return tw(S, t[1]); }), wby = tw(S, 'by'), wz = tw(S, 'zombies');
    var Yg = Y - 100 * g, x4 = rowXs(ws, 960), xz = rowXs([wby, wz], 960);
    GT.forEach(function (t, i) {
      c.part('g:' + t[0], function () { tile(S, t[1], x4[i], Yg, ws[i]); });
    });
    c.part('nob', function () { L.label(S, 'no be', x4[2], Yg - 150, { size: 52, caps: false }); });
    c.part('z:by', function (q) { tile(S, 'by', xz[0], Y + 110 + (1 - F.filmEase(q)) * 200, wby, 'a1'); }, { dur: 0.6 });
    c.part('z:zom', function (q) { tile(S, 'zombies', xz[1], Y + 110 + (1 - F.filmEase(q)) * 200, wz, 'a1'); }, { dur: 0.8 });
  }

  F.film({ id: 'passive', name: 'The passive voice', voice: 'af_heart', shots: [
    { id: 'title', card: true, say: 'The window was broken. So who broke it?', draw: function (S) { F.look.card(S, ['Who broke', 'the window?']); } },

    { id: 'active', scene: 'sent', draw: sent, beats: [
      { say: 'Start with a plain sentence: Sam broke the window.', show: ACTK, focus: ACTK, cam: 'wide' },
      { say: 'Sam is the one who does something,', focus: 'w:sam' },
      { say: 'and the window is what it happens to.', focus: ['w:the', 'w:win'] } ] },
    { id: 'roles', scene: 'sent', draw: sent, beats: [
      { say: 'Call Sam the doer,', show: 'role:doer', focus: ['w:sam', 'role:doer'] },
      { say: 'and the window the thing done to.', show: 'role:thing', focus: ['w:the', 'w:win', 'role:thing'] },
      { say: 'Doer first, then the action: the books call that active voice.', show: 'term:act', focus: ['term:act', 'w:sam'], pause: 0.6 } ] },
    { id: 'flip', scene: 'sent', draw: sent, beats: [
      { say: 'Now flip it, so the window comes first.', hide: ['role', 'term:act'], show: ['w:was', 'w:by'], set: { m: { to: 1, over: 2.2 } }, focus: ['w:the', 'w:win'] },
      { say: 'The window was broken by Sam.', focus: PASK },
      { say: 'Same news, but the thing done to now leads.', focus: ['w:the', 'w:win'] } ] },
    { id: 'glue', scene: 'sent', draw: sent, beats: [
      { say: 'To make that work, English adds two small words:', focus: ['w:was', 'w:by'] },
      { say: 'was, a helper in front of the action,', focus: ['w:was', 'w:verb'] },
      { say: 'and by, which brings the doer in at the back.', focus: ['w:by', 'w:sam'] } ] },
    { id: 'names', scene: 'sent', draw: sent, beats: [
      { say: 'The books call this order the passive voice.', show: 'term:pas', focus: ['term:pas', 'w:the', 'w:win'] },
      { say: 'And the doer after by is called the agent.', show: 'term:agent', focus: ['term:agent', 'w:sam', 'w:by'] },
      { say: 'Active voice puts the doer first; passive voice, the thing.', focus: ['term:pas', 'w:the', 'w:win'], pause: 0.6 } ] },
    { id: 'drop', scene: 'sent', draw: sent, beats: [
      { say: 'But the part with the agent is optional.', hide: 'term:pas', focus: ['w:by', 'w:sam', 'term:agent'] },
      { say: 'Drop it, and the sentence still works.', hide: ['w:by', 'w:sam', 'term:agent'], set: { d: { to: 1, over: 1.6 } }, focus: SHORTK },
      { say: 'The window was broken. By whom? It never says.', focus: SHORTK, pause: 0.8 } ] },

    { id: 'count', scene: 'count', draw: count, beats: [
      { say: 'Count the words: Sam broke the window is ' + words(fmt(N_ACT, 0)) + '.', show: 'top', focus: 'top', cam: 'wide' },
      { say: 'The window was broken is also ' + words(fmt(N_SHORT, 0)) + '.', show: 'bot', focus: 'bot' },
      { say: 'Same length, yet the doer has vanished.', show: 'gap', focus: ['gap', 'top:sam'], pause: 0.6 } ] },
    { id: 'fair', scene: 'count', draw: count, beats: [
      { say: 'Sometimes that is fair: nobody saw who did it.', focus: 'gap' },
      { say: 'But sometimes the writer would rather you not ask.', focus: ['bot:the', 'bot:win', 'bot:was', 'bot:broken', 'gap'], pause: 0.6 } ] },

    { id: 'guess', scene: 'guess', draw: guess, beats: [
      { say: 'So how do you spot one? A common guess is the word was.', show: ['r1', 'mk:1'], focus: ['r1:was', 'mk:1'], cam: 'wide' },
      { say: 'The cake was eaten: someone ate it, so yes, passive.', show: 'v:1', focus: ['r1', 'v:1'] } ] },
    { id: 'sweet', scene: 'guess', draw: guess, beats: [
      { say: 'But try it on: the cake was sweet.', show: ['r2', 'mk:2'], focus: ['r2', 'mk:2'] },
      { say: 'Same was, yet nobody did anything to the cake.', focus: ['r1:was', 'r2:was'] },
      { say: 'Sweet only describes it, so the guess fails.', show: 'v:2', focus: ['r2:sweet', 'v:2'], pause: 0.6 } ] },

    { id: 'rule1', scene: 'rule', draw: rule, beats: [
      { say: 'The real sign is two pieces, side by side.', show: 'eq', focus: 'eq', cam: 'wide' },
      { say: 'First a form of be, like is, was or were,', show: 'pic:be', focus: ['eq:be', 'pic:be'] },
      { say: 'then the action in its done form, like broken.', show: 'pic:v', focus: ['eq:v', 'pic:v'] } ] },
    { id: 'rule2', scene: 'rule', draw: rule, beats: [
      { say: 'The books call that done form the past participle.', show: 'term', focus: ['term', 'eq:v'] },
      { say: 'Were made, is eaten: the same two pieces.', set: { ex: { to: 2, over: 2.4 } }, focus: 'pic' },
      { say: 'Be, plus the past participle: that is the passive.', focus: ['eq', 'term'], pause: 0.6 } ] },

    { id: 'mist', scene: 'mist', draw: mist, beats: [
      { say: 'Test it on a famous one: mistakes were made.', show: 's', focus: 's', cam: 'wide' },
      { say: 'Were is the helper, made is the participle.', focus: ['s:1', 's:2'] },
      { say: 'So it is passive, and the doer, the agent, is missing.', show: 'gap', focus: 'gap', pause: 0.6 } ] },
    { id: 'zombie', scene: 'mist', draw: mist, beats: [
      { say: 'A handy check: add by zombies after the action.', hide: 'gap', show: 'z', focus: 'z' },
      { say: 'Mistakes were made by zombies still makes sense,', focus: ['s', 'z'] },
      { say: 'so the zombie test says passive.', focus: 'z', pause: 0.5 } ] },

    { id: 'got', scene: 'got', draw: got, beats: [
      { say: 'Now the edge of the rule: the window got broken.', show: 'g', focus: 'g', cam: 'wide' },
      { say: 'There is no be here, only got.', show: 'nob', focus: ['g:got', 'nob'] } ] },
    { id: 'predict', scene: 'got', draw: got, min: 7, beats: [
      { say: 'Is it passive? Try the zombie test yourself.', focus: 'g' } ] },
    { id: 'gotyes', scene: 'got', draw: got, beats: [
      { say: 'The window got broken by zombies: it works.', show: 'z', set: { g: { to: 1, over: 1.2 } }, focus: ['g', 'z'] },
      { say: 'So be plus participle is the usual sign, not the only one.', focus: ['g:got', 'g:broken'], pause: 0.6 } ] },

    { id: 'recap', scene: 'sent', draw: sent, beats: [
      { say: 'Back to Sam and the window.', show: ACTK, focus: ACTK, cam: 'wide' },
      { say: 'Passive puts the thing done to first,', show: ['w:was', 'w:by'], set: { m: { to: 1, over: 2 } }, focus: ['w:the', 'w:win'] } ] },
    { id: 'slip', scene: 'sent', draw: sent, beats: [
      { say: 'and lets the doer slip off the end.', hide: ['w:by', 'w:sam'], set: { d: { to: 1, over: 1.6 } }, focus: SHORTK, pause: 0.6 },
      { say: 'So when you read one, ask: by whom?', focus: SHORTK, pause: 0.8 } ] },

    { id: 'end', card: true, say: 'That is the passive voice.', draw: function (S) { F.look.card(S, ['Passive', 'voice']); } }
  ] });
})();
