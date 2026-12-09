/*
question:  How does your browser turn a website name into a number address?
wrong:     Your browser keeps one local phone book of every website; new and moved sites make it swell and go stale.
toy:       cafe.org -> 45.12.8.19; 3 hops (80 ms cold) vs 1 hop (2 ms cached); TTL = 60 s; moves to 45.12.8.99 with 40 s left.
picture:   Browser -> Resolver -> right-to-left three-tier servers (. -> .org -> cafe.org), plus a timed cache note.
terms:     IP address (number address), resolver (lookup helper), root server (top directory .), TLD server (.org directory), authoritative (site's own server), cache (saved note), TTL (timer), DNS (Domain Name System).
breaks:    When cafe.org moves to 45.12.8.99 while 40 s remain on the cache timer, the resolver returns the stale address.
remember:  A resolver walks the domain tree from right to left to find the number, then caches it until the timer expires.
*/

(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words;

  var DOMAIN_PARTS = ['cafe', 'org'];
  var DOMAIN = DOMAIN_PARTS.join('.');
  var TLD = '.' + DOMAIN_PARTS[1];

  var IP = [45, 12, 8, 19];
  var IP_STR = IP.join('.');
  var NEW_IP = [45, 12, 8, 99];
  var NEW_IP_STR = NEW_IP.join('.');

  var COLD_HOPS = 3;
  var COLD_MS = 80;
  var WARM_HOPS = 1;
  var WARM_MS = 2;
  var SPEEDUP = COLD_MS / WARM_MS;

  var TTL_S = 60;
  var REMAIN_S = 40;

  var BOOK_START = 4;
  var BOOK_END = 48;
  var BOOK_COLS = 8;
  var BOOK_ROWS = 6;

  function ipWords(arr) {
    return arr.map(function (n) { return words(fmt(n, 0)); }).join(' dot ');
  }

  function need(S, c) {
    var L = F.look;
    var nameW = 480, nameH = 160, nameCx = 460, cy = 480;
    var addrCx = 1380;
    var addrM = S.measure(IP_STR, { role: 'num', size: 110 });

    c.part('name', function () {
      L.chip(S, DOMAIN, nameCx, cy, { color: 'a1', size: 64, w: nameW, h: nameH });
    }, { wipe: 'right', dur: 0.6 });

    c.part('arrow', function (q) {
      var x0 = nameCx + nameW / 2 + 30;
      var x1 = addrCx - addrM.w / 2 - 40;
      var tip = F.geo.along(x0, cy, x1, cy, F.filmEase(q));
      L.arrow(S, x0, cy, tip[0], tip[1], { color: 'a1', w: 'data' });
    }, { dur: 0.6 });

    c.part('addr', function () {
      var box = { x: addrCx - addrM.w / 2, y: cy - addrM.h / 2, w: addrM.w, h: addrM.h };
      L.under(S, box);
      L.num(S, IP_STR, addrCx, cy, { size: 110, color: 'a2', maxW: 720 });
    });

    c.part('ipterm', function () {
      L.term(S, 'IP address', addrCx, cy + 165, { size: 54 });
    });
  }

  function book(S, c) {
    var L = F.look;
    var count = Math.round(c.v('count', BOOK_START));
    var stale = c.v('stale', 0);

    var bx = 340, by = 540, bw = 360, bh = 150;
    var cols = BOOK_COLS, rows = BOOK_ROWS, cellS = 82, gap = 14;
    var gridW = cols * cellS + (cols - 1) * gap;
    var gridH = rows * cellS + (rows - 1) * gap;
    var gx = 780, gy = 540 - gridH / 2;

    c.part('browser', function () {
      L.chip(S, 'browser', bx, by, { color: 'a2', size: 56, w: bw, h: bh });
      L.arrow(S, bx + bw / 2 + 24, by, gx - 28, by, { color: 'a2', w: 'data' });
    });

    c.part('grid', function () {
      L.cells(S, gx, gy, cols, rows, cellS, {
        gap: gap,
        fill: function (col, row) {
          var idx = row * cols + col;
          if (idx >= count) return false;
          if (stale > 0.5 && idx % 4 === 1) return { color: 'a1', tone: 0.85 };
          return { color: 'a2', tone: 0.55 };
        }
      });
    });

    c.part('cross', function (q) {
      var e = F.filmEase(q);
      var p1 = F.geo.along(gx - 20, gy - 20, gx + gridW + 20, gy + gridH + 20, e);
      var p2 = F.geo.along(gx - 20, gy + gridH + 20, gx + gridW + 20, gy - 20, e);
      L.line(S, gx - 20, gy - 20, p1[0], p1[1], { color: 'a1', w: 12 });
      L.line(S, gx - 20, gy + gridH + 20, p2[0], p2[1], { color: 'a1', w: 12 });
    }, { dur: 0.7 });
  }

  function helper(S, c) {
    var L = F.look;
    var bx = 420, hx = 1420, cy = 490, w = 380, h = 150;

    c.part('browser', function () {
      L.chip(S, 'browser', bx, cy, { color: 'a1', size: 58, w: w, h: h });
    });

    c.part('helper', function () {
      L.chip(S, 'helper', hx, cy, { color: 'a2', size: 58, w: w, h: h });
    });

    c.part('ask', function (q) {
      var x0 = bx + w / 2 + 30;
      var x1 = hx - w / 2 - 30;
      var tip = F.geo.along(x0, cy, x1, cy, F.filmEase(q));
      L.arrow(S, x0, cy, tip[0], tip[1], { color: 'a1', w: 'data' });
      L.label(S, DOMAIN + '?', (x0 + x1) / 2, cy - 75, { size: 50, color: 'a1', caps: false });
    }, { dur: 0.6 });

    c.part('res_term', function () {
      L.term(S, 'resolver', hx, cy + 165, { size: 54 });
    });
  }

  function drawHop(S, x0, y0, x1, y1, progress, labelText, labelX, labelY, labelColor) {
    var L = F.look;
    L.arrow(S, x0, y0, x1, y1, { color: 'a1', w: 'data' });
    if (progress > 0 && progress < 1) {
      var going = progress < 0.5;
      var u = going ? progress * 2 : (progress - 0.5) * 2;
      var pt = going ? F.geo.along(x0, y0, x1, y1, F.filmEase(u)) : F.geo.along(x1, y1, x0, y0, F.filmEase(u));
      L.disc(S, pt[0], pt[1], 18, { color: going ? 'a1' : 'a2' });
    }
    if (progress >= 0.5) {
      L.label(S, labelText, labelX, labelY, { size: 44, color: labelColor, caps: false });
    }
  }

  function lookup(S, c) {
    var L = F.look;
    var rx = 360, ry = 490, rw = 340, rh = 140;
    var sx = 1360, sw = 320, sh = 110;
    var yRoot = 190, yTld = 490, yAuth = 790;

    var h1 = c.v('h1', 0);
    var h2 = c.v('h2', 0);
    var h3 = c.v('h3', 0);

    c.part('resolver:box', function () {
      L.chip(S, 'resolver', rx, ry, { color: 'a2', size: 54, w: rw, h: rh });
    });

    c.part('resolver:ans', function () {
      var am = S.measure(IP_STR, { role: 'num', size: 90 });
      var box = { x: rx - am.w / 2, y: ry + 195 - am.h / 2, w: am.w, h: am.h };
      L.under(S, box);
      L.num(S, IP_STR, rx, ry + 195, { size: 90, color: 'a2', maxW: 520 });
    });

    c.part('root:chip', function () {
      L.chip(S, '.', sx, yRoot, { color: 'a2', size: 64, w: 280, h: sh });
    });

    c.part('root:term', function () {
      L.term(S, 'root server', sx, yRoot + 115, { size: 46 });
    });

    c.part('root:link', function () {
      drawHop(S, rx + rw / 2 + 24, ry - 30, sx - 140 - 24, yRoot, h1, 'ask ' + TLD, 810, 230, 'a1');
    });

    c.part('tld:chip', function () {
      L.chip(S, TLD, sx, yTld, { color: 'a2', size: 54, w: 280, h: sh });
    });

    c.part('tld:term', function () {
      L.term(S, 'TLD server', sx, yTld + 115, { size: 46 });
    });

    c.part('tld:link', function () {
      drawHop(S, rx + rw / 2 + 24, ry, sx - 140 - 24, yTld, h2, 'ask ' + DOMAIN, 860, 425, 'a1');
    });

    c.part('auth:chip', function () {
      L.chip(S, DOMAIN, sx, yAuth, { color: 'a2', size: 50, w: sw, h: sh });
    });

    c.part('auth:term', function () {
      L.term(S, 'authoritative', sx, yAuth + 115, { size: 46 });
    });

    c.part('auth:link', function () {
      drawHop(S, rx + rw / 2 + 24, ry + 30, sx - sw / 2 - 24, yAuth, h3, IP_STR, 840, 745, 'a2');
    });
  }

  function formal(S, c) {
    var L = F.look;
    var cy = 535, iconY = 380, termY = 685;
    var xCafe = 520, xOrg = 960, xDot = 1400;

    c.part('dns_term', function () {
      L.brace(S, xCafe - 170, 295, xDot + 110, 295, { side: 1, depth: 28, color: 'a1' });
      L.term(S, 'DNS', 960, 220, { size: 64 });
    });

    c.part('part:cafe', function () {
      L.disc(S, xCafe, iconY - 40, 12, { color: 'a2', hollow: true });
      L.disc(S, xCafe, iconY, 12, { color: 'a2', hollow: true });
      L.disc(S, xCafe, iconY + 40, 16, { color: 'a1' });
      L.chip(S, DOMAIN_PARTS[0], xCafe, cy, { color: 'a2', size: 84, w: 340, h: 150 });
      L.term(S, 'authoritative', xCafe, termY, { size: 46 });
    });

    c.part('part:org', function () {
      L.disc(S, xOrg, iconY - 30, 12, { color: 'a2', hollow: true });
      L.disc(S, xOrg, iconY + 25, 16, { color: 'a1' });
      L.chip(S, TLD, xOrg, cy, { color: 'a2', size: 84, w: 320, h: 150 });
      L.term(S, 'TLD server', xOrg, termY, { size: 46 });
    });

    c.part('part:dot', function () {
      L.disc(S, xDot, iconY, 18, { color: 'a1' });
      L.chip(S, '.', xDot, cy, { color: 'a1', size: 96, w: 220, h: 150 });
      L.term(S, 'root server', xDot, termY, { size: 46 });
    });

    c.part('rtl', function (q) {
      var xStart = xDot + 90, xEnd = xCafe - 150, y = 805;
      var tip = F.geo.along(xStart, y, xEnd, y, F.filmEase(q));
      L.arrow(S, xStart, y, tip[0], tip[1], { color: 'a1', w: 'data' });
      L.label(S, 'right to left', 960, 865, { size: 46, color: 'a1' });
    }, { dur: 0.8 });
  }

  function cache(S, c) {
    var L = F.look;
    var barX = 520, scalePx = 11;
    var coldW = COLD_MS * scalePx;
    var warmW = WARM_MS * scalePx;
    var ttl = c.v('ttl', TTL_S);
    var ttlMaxW = 580;
    var ttlFillW = Math.max(0, (ttl / TTL_S) * ttlMaxW);

    c.part('cold', function () {
      L.label(S, 'first visit', 220, 210, { size: 46, anchor: 'start', caps: false });
      L.block(S, barX, 165, coldW, 90, { color: 'a1', seed: 'cold' });
      L.label(S, fmt(COLD_MS, 0) + ' ms', barX + coldW + 28, 210, { size: 52, color: 'a1', anchor: 'start', caps: false });
    }, { wipe: 'right', dur: 0.7 });

    c.part('note:box', function () {
      L.chip(S, DOMAIN + '   ' + IP_STR, 600, 480, { color: 'a2', size: 50, w: 760, h: 150 });
    });

    c.part('note:term', function () {
      L.term(S, 'cache', 1180, 480, { size: 54 });
    });

    c.part('ttl:bar', function () {
      L.block(S, 220, 625, ttlMaxW, 64, { color: 'a2', tone: 0.18, seed: 'ttlbg' });
      if (ttlFillW > 2) {
        L.block(S, 220, 625, ttlFillW, 64, { color: 'a1', seed: 'ttlfg' });
      }
      L.label(S, fmt(Math.round(ttl), 0) + ' s', 220 + ttlMaxW + 28, 657, { size: 48, anchor: 'start', caps: false });
    });

    c.part('ttl:term', function () {
      L.term(S, 'TTL', 1180, 657, { size: 54 });
    });

    c.part('warm', function () {
      L.label(S, 'second visit', 220, 855, { size: 46, anchor: 'start', caps: false });
      L.block(S, barX, 810, warmW, 90, { color: 'a2', seed: 'warm' });
      L.label(S, fmt(WARM_MS, 0) + ' ms', barX + warmW + 28, 855, { size: 52, color: 'a2', anchor: 'start', caps: false });
    });
  }

  function breaks(S, c) {
    var L = F.look;
    var moved = c.v('moved', 0);
    var ttl = c.v('ttl', REMAIN_S);
    var cacheX = 480, serverX = 1420, topY = 300;
    var ttlW = 420;
    var ttlFill = Math.max(0, (ttl / TTL_S) * ttlW);

    c.part('cache', function () {
      L.label(S, 'cache', cacheX, topY - 105, { size: 46, color: 'a2' });
      L.chip(S, IP_STR, cacheX, topY + 20, { color: 'a2', size: 56, w: 480, h: 145 });
      L.block(S, cacheX - ttlW / 2, topY + 135, ttlW, 48, { color: 'a2', tone: 0.18, seed: 'bttlbg' });
      if (ttlFill > 2) {
        L.block(S, cacheX - ttlW / 2, topY + 135, ttlFill, 48, { color: 'a1', seed: 'bttlfg' });
      }
      L.label(S, fmt(Math.round(ttl), 0) + ' s', cacheX + ttlW / 2 + 24, topY + 159, { size: 44, anchor: 'start', caps: false });
    });

    c.part('server', function () {
      L.label(S, DOMAIN, serverX, topY - 105, { size: 46, color: 'a2', caps: false });
      L.chip(S, moved > 0.5 ? NEW_IP_STR : IP_STR, serverX, topY + 20, {
        color: moved > 0.5 ? 'a1' : 'a2',
        size: 56,
        w: 480,
        h: 145
      });
    });

    c.part('miss', function (q) {
      var targetY = 780;
      var tip = F.geo.along(cacheX, topY + 205, cacheX, targetY - 80, F.filmEase(q));
      L.arrow(S, cacheX, topY + 205, tip[0], tip[1], { color: 'a1', w: 'data' });
      L.chip(S, IP_STR, cacheX, targetY, { color: 'a1', size: 54, w: 440, h: 125 });
      L.line(S, cacheX - 180, targetY - 45, cacheX + 180, targetY + 45, { color: 'a1', w: 10 });
    }, { dur: 0.6 });

    c.part('fix', function (q) {
      var tip = F.geo.along(cacheX + 260, topY + 20, serverX - 260, topY + 20, F.filmEase(q));
      L.arrow(S, cacheX + 260, topY + 20, tip[0], tip[1], { color: 'a2', w: 'data' });
      var downTip = F.geo.along(serverX, topY + 115, serverX, 700, F.filmEase(q));
      L.arrow(S, serverX, topY + 115, downTip[0], downTip[1], { color: 'a2', w: 'data' });
      L.chip(S, NEW_IP_STR, serverX, 780, { color: 'a2', size: 56, w: 460, h: 130 });
    }, { dur: 0.7 });
  }

  function recap(S, c) {
    var L = F.look;
    var cy = 520;

    c.part('name', function () {
      L.chip(S, DOMAIN, 300, cy, { color: 'a1', size: 54, w: 360, h: 150 });
    });

    c.part('tree', function () {
      L.arrow(S, 500, cy, 640, cy, { color: 'a1', w: 'data' });
      L.chip(S, '. -> .org -> cafe', 930, cy, { color: 'a2', size: 46, w: 520, h: 150 });
    });

    c.part('addr', function () {
      var am = S.measure(IP_STR, { role: 'num', size: 84 });
      L.arrow(S, 1210, cy, 1550 - am.w / 2 - 30, cy, { color: 'a2', w: 'data' });
      var box = { x: 1550 - am.w / 2, y: cy - am.h / 2, w: am.w, h: am.h };
      L.under(S, box);
      L.num(S, IP_STR, 1550, cy, { size: 84, color: 'a2', maxW: 440 });
    });
  }

  F.film({
    id: 'dns',
    name: 'How Your Browser Finds a Website',
    voice: 'af_heart',
    shots: [
      {
        id: 'title',
        card: true,
        say: 'How does your browser find a website from just a name?',
        draw: function (S) { F.look.card(S, ['Name to', 'number']); }
      },
      {
        id: 'type',
        scene: 'need',
        draw: need,
        beats: [
          { say: 'You type cafe dot org into your browser.', show: 'name', focus: 'name', cam: { on: 'name', fit: 0.55 } },
          { say: 'Words are easy for people to remember.', focus: 'name' }
        ]
      },
      {
        id: 'num',
        scene: 'need',
        draw: need,
        beats: [
          { say: 'But the network only routes to a number.', show: ['arrow', 'addr'], focus: ['arrow', 'addr'], cam: 'wide' },
          { say: 'The books call that number an IP address.', show: 'ipterm', focus: ['addr', 'ipterm'], cam: 'wide', pause: 0.6 }
        ]
      },
      {
        id: 'guess',
        scene: 'book',
        draw: book,
        beats: [
          { say: 'You might guess your browser keeps one local phone book.', show: ['browser', 'grid'], focus: ['browser', 'grid'], cam: 'wide' },
          { say: 'Every website name paired with its number right on your device.', hide: 'browser', focus: 'grid', cam: { on: 'grid', fit: 0.55 } }
        ]
      },
      {
        id: 'fail',
        scene: 'book',
        draw: book,
        beats: [
          { say: 'But sites multiply and move every single day.', show: 'browser', cam: 'wide', set: { count: BOOK_END, over: 1.5 }, focus: 'grid' },
          { say: 'One local list swells fast and goes out of date.', set: { stale: 1, over: 1.0 }, show: 'cross', focus: ['grid', 'cross'], pause: 0.6 }
        ]
      },
      {
        id: 'ask_helper',
        scene: 'helper',
        draw: helper,
        beats: [
          { say: 'Instead, your browser relies on one nearby helper.', show: ['browser', 'helper'], focus: 'helper', cam: { on: 'helper', fit: 0.55 } },
          { say: 'It hands over the name cafe dot org.', show: 'ask', focus: ['browser', 'ask'], cam: 'wide' },
          { say: 'The books call that helper a resolver.', hide: 'ask', show: 'res_term', focus: ['helper', 'res_term'], cam: { on: ['helper', 'res_term'], fit: 0.55 }, pause: 0.6 }
        ]
      },
      {
        id: 'root_hop',
        scene: 'lookup',
        draw: lookup,
        beats: [
          { say: 'The resolver starts at the very top of the tree.', show: ['resolver:box', 'root:chip'], focus: 'root:chip', cam: { on: 'root:chip', z: 1.6 } },
          { say: 'The books call that top dot the root server.', show: 'root:term', focus: ['root:chip', 'root:term'], cam: { on: ['root:chip', 'root:term'], z: 1.7 } },
          { say: 'Root points the resolver down to the dot org server.', show: 'root:link', focus: ['root:chip', 'root:link'], set: { h1: 1, over: 1.4 }, cam: 'wide' }
        ]
      },
      {
        id: 'tld_hop',
        scene: 'lookup',
        draw: lookup,
        beats: [
          { say: 'Next, it asks dot org where cafe dot org lives.', show: ['tld:chip', 'tld:link'], focus: ['tld:chip', 'tld:link'], set: { h2: 1, over: 1.4 } },
          { say: 'That top-level domain, or TLD server, points to cafe dot org.', show: 'tld:term', focus: ['tld:chip', 'tld:term'], cam: 'wide' }
        ]
      },
      {
        id: 'auth_hop',
        scene: 'lookup',
        draw: lookup,
        beats: [
          { say: 'Third, it asks the server that owns cafe dot org.', show: ['auth:chip', 'auth:link'], focus: ['auth:chip', 'auth:link'], set: { h3: 1, over: 1.4 }, cam: 'wide' },
          { say: 'The books call that the authoritative server.', show: 'auth:term', focus: ['auth:chip', 'auth:term'], cam: 'wide' }
        ]
      },
      {
        id: 'answer',
        scene: 'lookup',
        draw: lookup,
        beats: [
          { say: 'It replies with the IP address, ' + ipWords(IP) + '.', show: 'resolver:ans', focus: 'resolver:ans', cam: 'wide', pause: 0.6 }
        ]
      },
      {
        id: 'reverse',
        scene: 'formal',
        draw: formal,
        beats: [
          { say: 'Read any domain name right to left, and you see the order.', show: ['part', 'rtl'], focus: 'rtl', cam: 'wide' },
          { say: 'The trailing dot stands for the root server.', focus: 'part:dot', cam: 'wide' },
          { say: 'Dot org names the TLD server for org sites.', focus: 'part:org', cam: 'wide' },
          { say: 'And cafe names the authoritative server with the number.', focus: 'part:cafe', cam: 'wide' }
        ]
      },
      {
        id: 'dns_name',
        scene: 'formal',
        draw: formal,
        beats: [
          { say: 'Together, this ladder is the Domain Name System, or DNS.', show: 'dns_term', focus: 'dns_term', cam: { on: [960, 535], z: 1.31 }, pause: 0.6 }
        ]
      },
      {
        id: 'cold_bar',
        scene: 'cache',
        draw: cache,
        beats: [
          { say: 'That first lookup took ' + words(fmt(COLD_HOPS, 0)) + ' trips and ' + words(fmt(COLD_MS, 0)) + ' milliseconds.', show: 'cold', focus: 'cold', cam: { on: 'cold', fit: 0.72 } }
        ]
      },
      {
        id: 'save_note',
        scene: 'cache',
        draw: cache,
        beats: [
          { say: 'So the resolver saves the pair on a short-term note.', show: 'note:box', focus: 'note:box', cam: { on: 'note:box', fit: 0.55 } },
          { say: 'The books call that saved memory a cache.', show: 'note:term', focus: ['note:box', 'note:term'], cam: 'wide' },
          { say: 'It sets a ' + words(fmt(TTL_S, 0)) + ' second timer, called its TTL.', show: ['ttl:bar', 'ttl:term'], focus: 'ttl', cam: 'wide' }
        ]
      },
      {
        id: 'second_visit',
        scene: 'cache',
        draw: cache,
        beats: [
          { say: 'Visit cafe dot org again, and the resolver checks its cache.', cam: 'wide', focus: 'note:box', set: { ttl: REMAIN_S, over: 1.0 } },
          { say: words(fmt(WARM_HOPS, 0)) + ' quick reply takes just ' + words(fmt(WARM_MS, 0)) + ' milliseconds, ' + words(fmt(SPEEDUP, 0)) + ' times faster.', show: 'warm', focus: ['cold', 'warm'], pause: 0.7 }
        ]
      },
      {
        id: 'move',
        scene: 'breaks',
        draw: breaks,
        beats: [
          { say: 'Now suppose cafe dot org moves to a new address ending in ' + words(fmt(NEW_IP[3], 0)) + '.', show: ['server', 'cache'], focus: 'server', set: { moved: 1, over: 1.2 }, cam: { on: 'server', fit: 0.55 } },
          { say: words(fmt(REMAIN_S, 0)) + ' seconds still remain on your resolver timer.', focus: 'cache', cam: { on: 'cache', fit: 0.55 } },
          { say: 'If your browser asks right now, which number will it get?', focus: 'cache', pause: 1.4 }
        ]
      },
      {
        id: 'stale',
        scene: 'breaks',
        draw: breaks,
        beats: [
          { say: 'The cache still hands out ' + words(fmt(IP[3], 0)) + ', so your page fails to load.', show: 'miss', focus: ['cache', 'miss'], cam: 'wide', pause: 0.6 }
        ]
      },
      {
        id: 'expire',
        scene: 'breaks',
        draw: breaks,
        beats: [
          { say: 'Once the timer hits zero, the resolver asks again and gets the new address.', hide: 'miss', show: 'fix', focus: ['cache', 'fix'], set: { ttl: 0, over: 1.4 }, pause: 0.6 }
        ]
      },
      {
        id: 'recap',
        scene: 'recap',
        draw: recap,
        beats: [
          { say: 'Your resolver climbs the domain tree right to left to find the number.', show: ['name', 'tree'], focus: ['name', 'tree'], cam: 'wide' },
          { say: 'Then it caches that answer until its timer runs out.', hide: 'name', show: 'addr', focus: ['tree', 'addr'], cam: { on: ['tree', 'addr'], z: 1.35 }, pause: 0.6 }
        ]
      },
      {
        id: 'end',
        card: true,
        say: 'That is DNS.',
        draw: function (S) { F.look.card(S, ['Domain Name', 'System']); }
      }
    ]
  });
})();
