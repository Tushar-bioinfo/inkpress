/*
question: How does your browser turn a website name into an address?
wrong: Send the name straight to the website. The attempt stalls at a blank destination.
toy: www.example.com maps to an illustrated address in the reserved 192.0.2 block.
     Count the resolver's outside questions from the route, then compare with a fresh saved answer.
picture: One request across a row of desks, each referral pointing to the next desk.
terms: DNS = name lookup system, recursive resolver = lookup helper, authoritative server =
       source for the address, IP address = destination number, cache = temporary saved answers.
breaks: When the saved answer expires, it can no longer answer the lookup by itself.
remember: Look up the name, follow the referrals, and reuse a fresh answer.
*/
(function () {
  const F = Fable;
  const name = 'www.example.com';
  const address = [192, 0, 2, 42].map(value => F.kit.fmt(value, 0)).join('.');
  const desks = ['Browser', 'Resolver', 'Root', '.com', 'Site’s DNS'];
  const outside = desks.slice(2);
  const coldCount = outside.length;
  const warmCount = 0; // A fresh cached answer needs no outside query.
  const word = value => F.kit.words(F.kit.fmt(value, 0));

  const xs = [240, 600, 960, 1320, 1680];
  const deskY = 680;
  const query = { color: 'a1', tone: 0.58 };
  const reply = { color: 'a2', tone: 0.23 };
  const label = (S, value, x, y, size = 54) =>
    F.look.label(S, value, x, y, { size, caps: false });
  const chip = (S, value, x, y, ink, w = 286, size = 50) =>
    F.look.chip(S, value, x, y, { ...ink, w, h: 126, size });

  function opening(S, c) {
    c.part('name', () => chip(S, name, 960, 320, query, 1220, 108));
    c.part('attempt', () => F.look.arrow(S, 960, 441, 960, 552, { color: 'a1', w: 12 }),
      { wipe: 'down' });
    c.part('blank', () => chip(S, '?', 960, 698, reply, 410, 120));
    c.part('number', () => F.look.num(S, address, 960, 520, { size: 218, maxW: 1440 }));
    c.part('ip', () => F.look.term(S, 'IP address', 960, 711));
  }

  function route(S, c) {
    c.part('desks', () => {
      desks.forEach((desk, index) => chip(S, desk, xs[index], deskY, reply));
    });
    function exchange(key, start, end, payload, ink, width) {
      c.part(key, q => {
        const from = xs[start];
        const to = xs[end];
        F.look.line(S, from, 487, from, 605, { color: ink.color, w: 5 });
        F.look.line(S, to, 487, to, 605, { color: ink.color, w: 5 });
        F.look.arrow(S, from, 487, to, 487, { color: ink.color, w: 11 });
        const movingX = from + (to - from) * q;
        // Keep the message above the route and inside the frame, even at the end desks.
        const x = Math.max(width / 2 + 100, Math.min(1820 - width / 2, movingX));
        chip(S, payload, x, 337, ink, width, 60);
      }, { dur: 1.15 });
    }
    c.part('local', () => chip(S, 'Saved answers', 360, 359, query, 560, 62));
    c.part('miss', () => chip(S, 'No answer', 360, 359, reply, 480, 72));
    exchange('askHelper', 0, 1, name, query, 675);
    c.part('resolver', () => F.look.term(S, 'Recursive resolver', 600, 367));
    exchange('askRoot', 1, 2, name, query, 675);
    exchange('fromRoot', 2, 1, '.com servers', reply, 490);
    exchange('askCom', 1, 3, name, query, 675);
    exchange('fromCom', 3, 1, 'Site’s DNS servers', reply, 630);
    exchange('askSite', 1, 4, name, query, 675);
    c.part('authority', () => F.look.term(S, 'Authoritative server', 1435, 367));
    exchange('fromSite', 4, 1, address, reply, 490);
    exchange('toBrowser', 1, 0, address, reply, 490);
    c.part('connected', () => F.look.num(S, address, 960, 345, { size: 170, maxW: 1440 }));
  }

  function formal(S, c) {
    const y = 610;
    const at = [300, 960, 1620];
    c.dim(0.54, () => {
      chip(S, 'Root', at[0], y, reply, 340);
      chip(S, '.com', at[1], y, reply, 340);
      chip(S, 'Site’s DNS', at[2], y, reply, 340);
    });
    c.part('referrals', () => {
      F.look.arrow(S, 482, y, 778, y, { color: 'a2', w: 12 });
      F.look.arrow(S, 1142, y, 1438, y, { color: 'a2', w: 12 });
      label(S, 'Referrals', 960, 367, 100);
    }, { wipe: 'right', dur: 0.75 });
    c.part('answer', () => F.look.num(S, address, 1310, 360, { size: 130, maxW: 900 }));
    c.part('dns', () => F.look.term(S, 'DNS', 960, 350, { size: 135 }));
    c.part('resolver', () => chip(S, 'Resolver', 960, 329, query, 565, 94));
    c.part('authority', () => F.look.term(S, 'Authoritative server', 1380, 360, { size: 60 }));
  }

  function compare(S, c) {
    function row(y, title, count, ink) {
      label(S, title, 400, y, 60);
      outside.slice(0, count).forEach((desk, index) => {
        F.look.block(S, 690 + index * 240, y - 55, 195, 110,
          { color: ink.color, tone: 0.72, seed: desk });
      });
      F.look.num(S, F.kit.fmt(count, 0), 1550, y, { size: 170 });
    }
    c.part('cold', () => row(370, 'First lookup', coldCount, query));
    c.part('warm', () => row(701, 'Saved answer', warmCount, reply), { wipe: 'right' });
  }

  function warm(S, c) {
    const browser = 430;
    const helper = 1490;
    function message(q, from, to, payload, ink) {
      F.look.arrow(S, from, 548, to, 548, { color: ink.color, w: 12 });
      chip(S, payload, from + (to - from) * q, 384, ink, 680, 62);
    }
    c.dim(0.54, () => {
      chip(S, 'Device', browser, deskY, reply, 420, 64);
      chip(S, 'Resolver', helper, deskY, reply, 420, 64);
    });
    c.part('save', q => chip(S, address, helper, 238 + 140 * q, reply, 620, 80), { dur: 0.9 });
    c.part('cache', () => F.look.term(S, 'Cache', helper, 378, { size: 100 }));
    c.part('predict', q => message(q, browser, helper, name, query), { dur: 1.15 });
    c.part('fresh', () => chip(S, address, helper, 378, reply, 620, 80));
    c.part('reuse', q => message(q, helper, browser, address, reply), { dur: 1.15 });
    c.part('local', () => chip(S, address, browser, 378, reply, 620, 80));
  }

  function expired(S, c) {
    c.part('timer', () => {
      chip(S, address, 960, 380, reply, 980, 115);
      F.look.block(S, 470, 494, 980, 44, { color: 'a2', tone: 0.15, seed: 'timer-track' });
      const remaining = c.v('remaining', 1);
      F.look.block(S, 470, 494, Math.max(1, remaining * 980), 44, { color: 'a2', seed: 'timer' });
      label(S, 'Freshness', 960, 626, 65);
    });
    c.part('refresh', q => {
      chip(S, 'Resolver', 420, 697, reply, 440, 65);
      chip(S, 'Site’s DNS', 1500, 697, reply, 440, 65);
      F.look.arrow(S, 655, 697, 1265, 697, { color: 'a1', w: 12 });
      chip(S, name, 420 + 1080 * q, 435, query, 700, 64);
    }, { dur: 1.15 });
    c.part('reuseReferral', () => {
      chip(S, 'Resolver', 420, 697, reply, 440, 65);
      chip(S, 'Site’s DNS', 1500, 697, reply, 440, 65);
      F.look.arrow(S, 655, 697, 1265, 697, { color: 'a2', w: 12 });
      label(S, 'Saved referral', 960, 439, 95);
    });
  }

  const beat = (say, focus, extra = {}) => ({ say, focus, ...extra });
  const shot = (id, scene, draw, ...beats) => ({ id, scene, draw, beats });

  F.film({ id: 'browser-dns', name: 'How your browser finds a website', voice: 'af_heart', shots: [
    { id: 'title', card: true, say: 'How does your browser find a website?', draw(S) { F.look.card(S, ['Finding a', 'website']); } },
    shot('type', 'opening', opening,
      beat('You type a name you can remember.', 'name'),
      beat('Maybe the browser just sends it to the website.', ['attempt', 'blank'])),
    shot('stuck', 'opening', opening,
      beat('But where would it send the message?', 'blank', { pause: 0.8 }),
      beat('It needs a number to use as the destination.', 'number', { hide: ['name', 'attempt', 'blank'] }),
      beat('That destination number is called an IP address.', ['number', 'ip'])),
    shot('local', 'route', route,
      beat('First, your device looks for an answer it already knows.', 'local', { show: 'desks' }),
      beat('On this first visit, it has no saved answer.', 'miss', { hide: 'local' })),
    shot('helper', 'route', route,
      beat('So it sends the name to a lookup helper.', 'askHelper', { hide: 'miss' }),
      beat('That helper is called a recursive resolver.', 'resolver', { hide: 'askHelper' })),
    shot('root', 'route', route,
      beat('Suppose the helper has nothing saved either.', 'resolver'),
      beat('It starts by asking a root server.', 'askRoot', { hide: 'resolver' }),
      beat('The root points it to the dot com servers.', 'fromRoot', { hide: 'askRoot' })),
    shot('suffix', 'route', route,
      beat('The helper asks a dot com server next.', 'askCom', { hide: 'fromRoot' }),
      beat('That server points it to the servers for the domain.', 'fromCom', { hide: 'askCom' })),
    shot('source', 'route', route,
      beat('The helper takes the same question to that source.', 'askSite', { hide: 'fromCom' }),
      beat('That source is called an authoritative server.', 'authority', { hide: 'askSite' })),
    shot('answer', 'route', route,
      beat('It sends the number back to the helper.', 'fromSite', { hide: 'authority' }),
      beat('The helper hands the answer back to you.', 'toBrowser', { hide: 'fromSite' }),
      beat('Now your browser has an address it can connect to.', 'connected', { hide: 'toBrowser', pause: 0.6 })),
    shot('rule', 'formal', formal,
      beat('Each referral tells the helper where to ask next.', 'referrals'),
      beat('The source for the domain supplies the actual answer.', 'answer', { hide: 'referrals' })),
    shot('dns', 'formal', formal,
      beat('This name lookup system is called DNS.', 'dns', { hide: 'answer' }),
      beat('The lookup helper, or resolver, does the asking.', 'resolver', { hide: 'dns' }),
      beat('The address comes from the authoritative server, the source.', 'authority', { hide: 'resolver' })),
    shot('save', 'warm', warm,
      beat('The helper keeps a temporary copy of the answer.', 'save'),
      beat('That temporary store is called a cache.', 'cache', { hide: 'save' })),
    { ...shot('predict', 'warm', warm,
      beat('Another device asks for the same name. Where should the helper look?', 'predict', { hide: 'cache' })), min: 7 },
    shot('reuse', 'warm', warm,
      beat('The answer is still fresh in its cache.', 'fresh', { hide: 'predict' }),
      beat('So it answers straight from that saved copy.', 'reuse', { hide: 'fresh' }),
      beat('A repeat visit on your device can stay local, too.', 'local', { hide: 'reuse' })),
    shot('count', 'compare', compare,
      beat('Our helper asked ' + word(coldCount) + ' servers for the first lookup.', 'cold'),
      beat('With a fresh saved answer, that drops to ' + word(warmCount) + '.', 'warm'),
      beat('Skipping those round trips is what saves time.', 'warm', { pause: 0.6 })),
    shot('expires', 'expired', expired,
      beat('Now let that same saved answer expire.', 'timer', { set: { remaining: { to: 0, over: 2.5 } } }),
      beat('The helper needs a fresh answer from the network.', 'refresh', { hide: 'timer' }),
      beat('Any referrals it still has can shorten the trip.', 'reuseReferral', { hide: 'refresh' })),
    { id: 'end', card: true, say: 'Look up the name, follow referrals, and reuse a fresh answer.', draw(S) { F.look.card(S, ['Names into', 'addresses']); } }
  ] });
})();
