/*
question:  you type a name; the machine needs a number. Who gets asked, in what order, and why is it fast the second time?
wrong:     one giant list of every name on one machine. On screen: questions fly in from everywhere, pile up, it falls over.
toy:       shop.example.com -> 203.0.113.7. Trip: you -> resolver 10 ms, root 30 ms, .com 30 ms, example's server 40 ms
           = 110 ms first time; 10 ms again (resolver remembers) = 11x faster. Second case mail.example.com: 10 + 40 = 50 ms.
           Note timer (TTL) 300 s. Break: shop moves to 203.0.113.9, the note still says .7 until the timer hits zero.
picture:   you, the helper, and a staircase of three servers (root, .com, example.com) with a token walking between them.
terms:     IP address (the number), resolver (the helper), root server (the top), authoritative server (the one that
           knows), cache (the written note), DNS (the whole system). TTL spoken beside the note timer.
breaks:    a remembered answer goes stale: the shop moves, the note keeps the old number until its timer runs out.
remember:  ask the nearest memory first; if no one remembers, read the name from the right and walk down.
*/
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words, G = F.geo;

  // ---- the toy, computed ----
  var NAME = 'shop.example.com', ADDR = '203.0.113.7', NEW = '203.0.113.9';
  var HOP = [10, 30, 30, 40];                                    // ms: resolver, root, .com, example's server
  var FIRST = HOP.reduce(function (a, b) { return a + b; }, 0);  // 110
  var AGAIN = HOP[0];                                            // 10
  var RATIO = FIRST / AGAIN;                                     // 11
  var MAIL = HOP[0] + HOP[3];                                    // 50
  var TTL = 300;
  var DIG = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  function sayIP(s) { return s.split('').map(function (ch) { return ch === '.' ? 'dot' : DIG[+ch]; }).join(' '); }
  var NEWEND = words(fmt(+NEW.split('.')[3], 0));

  // ---- the network layout (trip, cache, mail, stale, rule scenes) ----
  var P = { you: [230, 540], res: [760, 540], root: [1500, 210], com: [1500, 540], ex: [1500, 870] };
  var CW = { you: 380, res: 420, root: 520, com: 520, ex: 520 }, CH = 170;
  function cbox(k) { return G.box(P[k][0] - CW[k] / 2, P[k][1] - CH / 2, CW[k], CH); }
  var TP = {}; Object.keys(P).forEach(function (k) { TP[k] = [P[k][0], P[k][1] - 125]; });
  function go(k, over) {
    var o = over || 1.0;
    return { tx: { to: TP[k][0], over: o }, ty: { to: TP[k][1], over: o }, tv: { to: 1, over: 0.3 } };
  }
  function jump(k) { return { tx: { to: TP[k][0], over: 0.01 }, ty: { to: TP[k][1], over: 0.01 } }; }

  function net(S, c) {
    var L = F.look;
    var srv = { root: 'root', com: '.com', ex: 'example.com' };
    ['root', 'com', 'ex'].forEach(function (k) {
      c.part('srv:' + k, function () {
        L.link(S, cbox('res'), cbox(k), { color: 'soft' });
        L.chip(S, srv[k], P[k][0], P[k][1], { color: 'a2', w: CW[k], h: CH, size: 64 });
      });
    });
    c.part('srv:rec', function () {
      L.label(S, NEW, P.ex[0], P.ex[1] - 170, { size: 60, caps: false });
    });
    c.part('who:you', function () {
      L.chip(S, 'you', P.you[0], P.you[1], { color: 'a1', w: CW.you, h: CH, size: 72 });
    });
    c.part('who:res', function () {
      L.link(S, cbox('you'), cbox('res'), { color: 'soft' });
      L.chip(S, 'helper', P.res[0], P.res[1], { color: 'a1', w: CW.res, h: CH, size: 72 });
    });
    var fresh = c.v('fresh', 0), ttl = c.v('ttl', TTL);
    c.part('note:you', function () {
      L.block(S, P.you[0] - 190, 720, 380, 110, { color: 'a1', tone: 0.25, seed: 'ny' });
      L.label(S, ADDR, P.you[0], 775, { size: 54, caps: false });
    });
    c.part('note:res', function () {
      L.block(S, P.res[0] - 200, 720, 400, 110, { color: 'a1', tone: 0.25, seed: 'nr' });
      L.label(S, fresh > 0.5 ? NEW : ADDR, P.res[0], 775, { size: 54, caps: false });
    });
    c.part('note:ttl', function () {
      L.label(S, 'TTL ' + fmt(Math.max(0, ttl), 0) + ' s', P.res[0], 895, { size: 60, caps: false });
    });
    c.part('addr', function (q) {
      L.num(S, ADDR, 520, 860, { size: 150, color: 'a2' });
    });
    c.part('ms', function (q) {
      L.num(S, fmt(MAIL * q, 0) + ' ms', 520, 850, { size: 220, color: 'a2' });
    }, { dur: 1.0 });
    c.part('tag:res', function () { L.term(S, 'resolver', P.res[0], 300); });
    c.part('tag:root', function () { L.term(S, 'root server', 1000, 240); });
    c.part('tag:auth', function () { L.term(S, 'authoritative server', 560, 860); });
    c.part('tag:cache', function () { L.term(S, 'cache', 500, 300); });
    // the token: the question in flight (pink), always lit while it travels
    var tv = c.v('tv', 0), tx = c.v('tx', TP.you[0]), ty = c.v('ty', TP.you[1]);
    if (tv > 0.01) c.dim(tv, function () { L.disc(S, tx, ty, 22, { color: 'a1' }); });
  }

  // ---- scene: a name, a number ----
  function need(S, c) {
    var L = F.look;
    c.part('name', function () { L.label(S, NAME, 960, 300, { size: 110, caps: false }); });
    c.part('arrow', function (q) { L.arrow(S, 960, 400, 960, 400 + 170 * q, { color: 'a1', w: 10 }); }, { dur: 0.7 });
    c.part('addr', function () { L.num(S, ADDR, 960, 700, { size: 190, color: 'a2' }); }, { wipe: 'right', dur: 0.8 });
    c.part('term', function () { L.term(S, 'IP address', 960, 900); });
  }

  // ---- scene: the wrong guess, one big list ----
  function book(S, c) {
    var L = F.look, n = c.v('n', 0);
    c.part('asks', function () {
      for (var i = 0; i < 120; i++) {
        var p = Math.max(0, Math.min(1, (n - i) / 8));
        if (p <= 0) continue;
        var a = (i * 137.5) * Math.PI / 180, layer = Math.floor(i / 24);
        var sx = 960 + 860 * Math.cos(a), sy = 540 + 470 * Math.sin(a);
        var ex = 960 + (340 + layer * 30) * Math.cos(a), ey = 540 + (130 + layer * 28) * Math.sin(a);
        var pt = G.along(sx, sy, ex, ey, F.filmEase(p));
        L.disc(S, pt[0], pt[1], 14, { color: 'a1' });
      }
    });
    c.part('list', function () { L.chip(S, 'one big list', 960, 540, { color: 'a2', w: 600, h: 170, size: 60 }); });
    c.part('fail', function () { L.label(S, 'overloaded', 960, 930, { size: 60 }); });
  }

  // ---- scene: the name read from the right ----
  function read(S, c) {
    var L = F.look, SZ = 140, Y = 700;
    var bits = ['shop', '.', 'example', '.', 'com', '.'];
    var ws = bits.map(function (b) { return S.measure(b, { role: 'label', size: SZ }).w; });
    var W = ws.reduce(function (a, b) { return a + b; }, 0), x = 960 - W / 2, cx = [];
    ws.forEach(function (w) { cx.push(x + w / 2); x += w; });
    var pics = { root: [Math.min(cx[5], 1640), 200, 280, 'root'], com: [cx[4], 350, 280, '.com'], ex: [cx[2], 500, 340, 'example'] };
    function pb(k) { var p = pics[k]; return G.box(p[0] - p[2] / 2, p[1] - 60, p[2], 120); }
    // the dots between the labels are fixed ground
    L.label(S, '.', cx[1], Y, { size: SZ, caps: false });
    L.label(S, '.', cx[3], Y, { size: SZ, caps: false });
    c.part('lv:shop:lab', function () { L.label(S, 'shop', cx[0], Y, { size: SZ, caps: false }); });
    c.part('lv:ex:lab', function () { L.label(S, 'example', cx[2], Y, { size: SZ, caps: false }); });
    c.part('lv:com:lab', function () { L.label(S, 'com', cx[4], Y, { size: SZ, caps: false }); });
    c.part('lv:root:dot', function () { L.label(S, '.', cx[5], Y, { size: SZ, caps: false, color: 'a1' }); });
    ['root', 'com', 'ex'].forEach(function (k) {
      c.part('lv:' + k + ':pic', function () {
        var p = pics[k];
        L.chip(S, p[3], p[0], p[1], { color: 'a2', w: p[2], h: 120, size: 60 });
      });
    });
    c.part('lv:link', function () {
      L.link(S, pb('root'), pb('com'), { color: 'a1' });
      L.link(S, pb('com'), pb('ex'), { color: 'a1' });
    }, { wipe: 'down', dur: 0.8 });
    c.part('lv:root:tag', function () { L.term(S, 'root server', Math.min(cx[5], 1640), 880); });
    c.part('lv:ex:tag', function () { L.term(S, 'authoritative server', cx[2], 880); });
    c.part('dns', function () { L.term(S, 'DNS', 960, 880, { size: 72 }); });
  }

  // ---- scene: measure the trip ----
  var X0 = 400, XW = 1280, XMAX = 120;
  function sx(v) { return X0 + XW * v / XMAX; }
  var CUM = [0]; HOP.forEach(function (h, k) { CUM.push(CUM[k] + h); });
  function time(S, c) {
    var L = F.look;
    c.part('axis', function () {
      L.line(S, sx(0), 905, sx(XMAX), 905, { color: 'soft', w: 'thin' });
      [0, 50, 100].forEach(function (v) { L.label(S, fmt(v, 0), sx(v), 950, { size: 44, caps: false }); });
      L.label(S, 'ms', sx(XMAX), 950, { size: 44, caps: false });
      L.label(S, 'first', X0 - 40, 550, { size: 56, anchor: 'end' });
    });
    HOP.forEach(function (h, k) {
      c.part('seg:' + k, function (q) {
        var x = sx(CUM[k]) + 4, w = (sx(CUM[k + 1]) - sx(CUM[k]) - 8) * q;
        L.block(S, x, 480, w, 140, { color: 'a2', tone: k % 2 ? 0.55 : 0, seed: 's' + k });
        L.label(S, fmt(h, 0), sx(CUM[k]) + (sx(CUM[k + 1]) - sx(CUM[k])) / 2, 430, { size: 56, caps: false });
      }, { dur: 0.7 });
    });
    c.part('again', function (q) {
      L.label(S, 'again', X0 - 40, 790, { size: 56, anchor: 'end' });
      L.block(S, sx(0) + 4, 720, (sx(AGAIN) - sx(0) - 8) * q, 140, { color: 'a1', seed: 'ag' });
      L.label(S, fmt(AGAIN, 0), sx(AGAIN / 2), 680, { size: 56, caps: false });
    }, { dur: 0.6 });
    c.part('hero:a', function (q) { L.num(S, fmt(FIRST * q, 0) + ' ms', 960, 250, { size: 220, color: 'a2' }); }, { dur: 1.2 });
    c.part('hero:b', function (q) { L.num(S, fmt(AGAIN, 0) + ' ms', 960, 250, { size: 220, color: 'a1' }); });
  }

  F.film({ id: 'dns', name: 'How your browser finds a website', voice: 'af_heart', shots: [
    { id: 'title', card: true, say: 'How does your browser find a website from just its name?',
      draw: function (S) { F.look.card(S, ['Finding', 'a website']); } },

    { id: 'name', scene: 'need', draw: need, beats: [
      { say: 'You type a name, like shop dot example dot com.', show: 'name', focus: 'name', cam: 'wide' },
      { say: 'But the internet finds machines by number, like this.', show: ['arrow', 'addr'], focus: 'addr' } ] },
    { id: 'number', scene: 'need', draw: need, beats: [
      { say: 'The books call it an IP address.', show: 'term', focus: ['addr', 'term'], cam: { on: ['addr', 'term'], z: 1.3 }, pause: 0.4 },
      { say: 'So who turns the name into the number?', focus: ['name', 'addr'], cam: 'wide', pause: 0.6 } ] },

    { id: 'guess', scene: 'book', draw: book, beats: [
      { say: 'A sensible guess: one giant list of every name.', show: 'list', focus: 'list', cam: 'wide' },
      { say: 'Every computer asks it whenever it needs an address.', show: 'asks', set: { n: { to: 30, over: 2 } }, focus: ['list', 'asks'] } ] },
    { id: 'drown', scene: 'book', draw: book, beats: [
      { say: 'But that means billions of questions every second.', set: { n: { to: 128, over: 3 } }, focus: 'asks' },
      { say: 'One machine cannot carry the whole world, so it falls over.', show: 'fail', focus: ['list', 'fail'], cam: { on: ['list', 'fail'], z: 1.3 }, pause: 0.6 } ] },

    { id: 'helper', scene: 'trip', draw: net, beats: [
      { say: 'Really, your computer first checks its own memory: nothing.', show: 'who:you', focus: 'who:you', cam: 'wide' },
      { say: 'So it asks a helper, usually run by your internet provider.', show: 'who:res', focus: 'who:res', set: go('res') },
      { say: 'The books call this helper a resolver.', show: 'tag:res', focus: ['who:res', 'tag:res'], cam: { on: ['who', 'tag:res'], z: 1.3 } },
      { say: 'The helper, the resolver, does not know either.', hide: 'tag:res', focus: 'who:res', cam: 'wide' } ] },
    { id: 'root', scene: 'trip', draw: net, beats: [
      { say: 'It asks a server at the very top.', show: 'srv:root', focus: 'srv:root', set: go('root') },
      { say: 'The books call these root servers.', show: 'tag:root', focus: ['srv:root', 'tag:root'] },
      { say: 'The root does not know the shop, only who handles com.', hide: 'tag:root', focus: 'srv:root', set: go('res') } ] },
    { id: 'com', scene: 'trip', draw: net, beats: [
      { say: 'So the resolver asks a com server next.', show: 'srv:com', focus: 'srv:com', set: go('com') },
      { say: 'It only knows who runs example.', focus: 'srv:com', set: go('res') } ] },
    { id: 'auth', scene: 'trip', draw: net, beats: [
      { say: 'Last, it asks the example server, which holds the answer.', show: 'srv:ex', focus: 'srv:ex', set: go('ex') },
      { say: 'The books call it the authoritative server.', show: 'tag:auth', focus: ['srv:ex', 'tag:auth'], pause: 0.4 } ] },
    { id: 'reply', scene: 'trip', draw: net, beats: [
      { say: 'It answers ' + sayIP(ADDR) + '.', hide: 'tag:auth', show: 'addr', focus: 'addr', set: go('res') },
      { say: 'The resolver hands that number back to you.', focus: ['who:you', 'addr'], set: go('you'), pause: 0.6 } ] },

    { id: 'read', scene: 'read', draw: read, beats: [
      { say: 'Why that order? It is in the name.', show: ['lv:shop:lab', 'lv:ex:lab', 'lv:com:lab'], focus: ['lv:shop:lab', 'lv:ex:lab', 'lv:com:lab'], cam: 'wide' },
      { say: 'Read it from the right, past a hidden dot at the end.', show: 'lv:root:dot', focus: 'lv:root:dot' } ] },
    { id: 'levels', scene: 'read', draw: read, beats: [
      { say: 'That last dot is the top: the root server.', show: ['lv:root:pic', 'lv:root:tag'], focus: ['lv:root:dot', 'lv:root:pic', 'lv:root:tag'] },
      { say: 'Next comes com, handled by the com servers.', hide: 'lv:root:tag', show: 'lv:com:pic', focus: ['lv:com:lab', 'lv:com:pic'] },
      { say: 'Then example, whose own server knows the shop.', show: 'lv:ex:pic', focus: ['lv:ex:lab', 'lv:ex:pic'] },
      { say: 'The one that knows: the authoritative server.', show: 'lv:ex:tag', focus: ['lv:ex:pic', 'lv:ex:tag'] } ] },
    { id: 'tree', scene: 'read', draw: read, beats: [
      { say: 'Each level only knows the level just below it.', hide: 'lv:ex:tag', show: 'lv:link', focus: ['lv:link', 'lv:root:pic', 'lv:com:pic', 'lv:ex:pic'] },
      { say: 'So no single machine needs the whole list.' },
      { say: 'The books call this system the DNS, the Domain Name System.', show: 'dns', focus: ['dns', 'lv:link'], pause: 0.6 } ] },

    { id: 'measure', scene: 'time', draw: time, beats: [
      { say: 'Now measure how long that first trip took.', show: 'axis', focus: 'axis', cam: 'wide' },
      { say: words(fmt(HOP[0], 0)) + ' milliseconds to reach the resolver.', show: 'seg:0', focus: 'seg:0' },
      { say: words(fmt(HOP[1], 0)) + ' to the root, and ' + words(fmt(HOP[2], 0)) + ' to com.', show: ['seg:1', 'seg:2'], focus: ['seg:1', 'seg:2'] },
      { say: words(fmt(HOP[3], 0)) + ' more to the authoritative server.', show: 'seg:3', focus: 'seg:3' },
      { say: words(fmt(FIRST, 0)) + ' milliseconds, before the page even starts.', show: 'hero:a', focus: ['seg', 'hero:a'], pause: 0.6 } ] },
    { id: 'predict', scene: 'time', draw: time, min: 7,
      say: 'Now you visit the shop again. How long this time?', focus: 'hero:a' },
    { id: 'fast', scene: 'time', draw: time, beats: [
      { say: 'Only ' + words(fmt(AGAIN, 0)) + ', because the resolver still remembers.', hide: 'hero:a', show: ['again', 'hero:b'], focus: ['again', 'hero:b'] },
      { say: 'That is ' + words(fmt(RATIO, 0)) + ' times faster.', focus: ['seg', 'again'], pause: 0.6 } ] },

    { id: 'notes', scene: 'cache', draw: net, beats: [
      { say: 'Here is why: look at that trip again.', show: ['who', 'srv:root', 'srv:com', 'srv:ex'], focus: 'who', cam: 'wide' },
      { say: 'On the way back, each stop writes the answer down.', show: ['note:you', 'note:res'], focus: ['note:you', 'note:res'] },
      { say: 'The books call this memory a cache.', show: 'tag:cache', focus: ['note:res', 'tag:cache'], pause: 0.4 } ] },
    { id: 'short', scene: 'cache', draw: net, beats: [
      { say: 'Next time, the question stops at the first note that knows.', hide: 'tag:cache', focus: ['who:res', 'note:res'], set: go('res') },
      { say: 'And one resolver serves thousands of people nearby.', focus: ['who:res', 'note:res'], cam: { on: ['who', 'note'], z: 1.3 } },
      { say: 'So most questions never climb to the top, and nothing drowns.', focus: 'who:res', cam: 'wide' } ] },
    { id: 'timer', scene: 'cache', draw: net, beats: [
      { say: 'But each note comes with a timer, set by the shop.', show: 'note:ttl', focus: ['note:res', 'note:ttl'] },
      { say: 'Its book name is time to live: here, ' + words(fmt(TTL, 0)) + ' seconds.', focus: 'note:ttl', pause: 0.4 } ] },

    { id: 'mail', scene: 'mail', draw: net, beats: [
      { say: 'Test it on a new name: mail dot example dot com.', show: ['who', 'srv:root', 'srv:com', 'srv:ex'], focus: 'who:you', cam: 'wide', set: jump('res') } ] },
    { id: 'mailguess', scene: 'mail', draw: net, min: 7,
      say: 'Which servers will the resolver ask this time?', focus: ['srv:root', 'srv:com', 'srv:ex'] },
    { id: 'mailans', scene: 'mail', draw: net, beats: [
      { say: 'Only one: it already noted where the example server is.', focus: ['who:res', 'srv:ex'], set: go('ex') },
      { say: 'It skips the root and com entirely.', focus: ['srv:root', 'srv:com'], set: go('res') },
      { say: words(fmt(MAIL, 0)) + ' milliseconds, instead of ' + words(fmt(FIRST, 0)) + '.', show: 'ms', focus: 'ms', pause: 0.6 } ] },

    { id: 'move', scene: 'stale', draw: net, beats: [
      { say: 'Now the shop moves to a new machine, with a new number.', show: ['who:res', 'srv:ex'], focus: 'srv:ex', cam: 'wide', set: jump('res') },
      { say: 'Its own server now gives a number ending in ' + NEWEND + '.', show: 'srv:rec', focus: ['srv:ex', 'srv:rec'] },
      { say: 'But the resolver still holds the old note.', show: ['note:res', 'note:ttl'], focus: 'note:res' } ] },
    { id: 'wrong', scene: 'stale', draw: net, beats: [
      { say: 'So people are sent to the old door, where nothing answers.', show: 'who:you', focus: ['who:you', 'note:res'], set: go('you'), pause: 0.4 } ] },
    { id: 'expire', scene: 'stale', draw: net, beats: [
      { say: 'Only when the timer runs down to zero', focus: 'note:ttl', set: { ttl: { to: 0, over: 2.6 } } },
      { say: 'does the resolver ask again and get the new number.', focus: ['note:res', 'srv:rec'], set: { fresh: { to: 1, over: 0.3 } } },
      { say: 'Fast answers cost freshness: a long timer keeps a stale note longer.', focus: ['note:res', 'note:ttl'], pause: 0.6 } ] },

    { id: 'rule', scene: 'rule', draw: net, beats: [
      { say: 'So the rule is: ask the nearest memory first.', show: 'who', focus: 'who', cam: 'wide' },
      { say: 'If no one remembers, read the name from the right and walk down.', show: ['srv:root', 'srv:com', 'srv:ex'], focus: ['srv:root', 'srv:com', 'srv:ex'], pause: 0.8 } ] },

    { id: 'end', card: true, say: 'That is how your browser finds a website: the DNS lookup.',
      draw: function (S) { F.look.card(S, ['The DNS', 'lookup']); } }
  ] });
})();
