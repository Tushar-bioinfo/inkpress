(function (global) {
  'use strict';

  // Parts v2: the asset library. Every part is drawn with the pens only (felt line, offset
  // fill, halftone), so it follows look and palette. Common params: c (main colour),
  // a (alpha), draw (0..1 draw-on), live (focus). Angles inside parts are SCREEN degrees:
  // clockwise from +x (y points down), so 90 = straight down.

  const Ink = (global.Ink = global.Ink || {});
  const DEG = Math.PI / 180;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const seg = (d, a, b) => clamp((d - a) / (b - a), 0, 1); // staged draw-on
  const pol = (r, deg) => [r * Math.cos(deg * DEG), r * Math.sin(deg * DEG)];
  const arcPts = (r, a0, a1, cx, cy) => {
    const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) / 4));
    const out = [];
    for (let i = 0; i <= n; i++) {
      const [x, y] = pol(r, a0 + ((a1 - a0) * i) / n);
      out.push([x + (cx || 0), y + (cy || 0)]);
    }
    return out;
  };
  const common = (p) => ({ a: p.a != null ? p.a : 1, draw: p.draw != null ? clamp(p.draw, 0, 1) : 1 });

  // ---------- medallion (kept) ----------
  Ink.part('medallion', function (S, p, size) {
    const r = (size || 84) * 0.5;
    const c = p.c || 'c1';
    const { a, draw } = common(p);
    const ringW = Math.max(3, Math.min(6, size * 0.055));
    S.circle(0, 0, r * 0.84, {
      c, fc: c, fill: p.fill || 'shade', w: 0, off: true,
      offX: Math.min(8, r * 0.19), offY: Math.min(8, r * 0.19),
      a, draw, overshoot: 0, wobble: 0.9, id: p.id ? p.id + '-disc' : undefined,
    });
    S.ring(0, 0, r, {
      c: p.ringC || 'ink', w: ringW, dash: [Math.max(8, r * 0.30), Math.max(6, r * 0.21)],
      a, draw, wobble: 1.0, id: p.id ? p.id + '-ring' : undefined,
    });
    if (p.sticker) {
      S.sticker(p.sticker, p.stickerDx || 0, p.stickerDy || 0, size * (p.stickerScale || 0.8), {
        c: p.stickerC || c, a: a * seg(draw, 0.4, 1), flip: Boolean(p.flip),
        offX: Math.min(8, r * 0.07), offY: Math.min(8, r * 0.07),
      });
    }
  });

  // ---------- lamp {on, c, dir} ----------
  // Round bulb (hero outline, offset fill in c arriving with `on`), small open filament
  // loop, ribbed base behind (2 ribs, shade), 5 ray ticks when on, a flat 16 % halo when on > 0.5.
  Ink.part('lamp', function (S, p, size) {
    const R = (size || 220) / 3.5;
    const on = clamp(p.on != null ? p.on : 1, 0, 1);
    const c = p.c || 'c3';
    const { a, draw } = common(p);
    const DIRS = { right: 0, down: 90, left: 180, up: -90 };
    const rot = typeof p.dir === 'number' ? p.dir : (DIRS[p.dir || 'right'] || 0);
    S.g({ rot }, () => {
      const halo = S.tw(on, 0.5, 1, 'out');
      if (halo > 0.01) {
        S.circle(0, 0, R * (1.22 + 0.3 * halo), { w: 0, fill: 'solid', fillAlpha: 0.16, fc: c, off: false, a: a * halo * seg(draw, 0.6, 1), overshoot: 0 });
      }
      // Base (behind the bulb): rounded block, shade fill, two ribs.
      const bx = -1.74 * R, bw = 1.02 * R, bh = 1.1 * R;
      S.rect(bx, -bh / 2, bw, bh, { r: 0.18 * R, c: 'ink', fc: p.baseC || 'c4', fill: 'shade', w: 'hero', a, draw: seg(draw, 0, 0.5) });
      for (const k of [0.34, 0.62]) {
        S.line(bx + bw * k, -bh / 2 + 7, bx + bw * k, bh / 2 - 7, { c: 'ink', w: 'mark', a, draw: seg(draw, 0.35, 0.65) });
      }
      // Bulb: opaque glass (paper2), lit fill in c with the print offset, hero outline.
      S.circle(0, 0, R, { w: 0, fill: 'solid', fc: 'paper2', off: false, a: a * seg(draw, 0.2, 0.5), overshoot: 0 });
      if (on > 0.01) {
        S.circle(0, 0, R, { w: 0, fill: 'solid', fc: c, fillAlpha: 0.94 * on, a: a * seg(draw, 0.5, 0.9), overshoot: 0 });
      }
      S.circle(0, 0, R, { c: 'ink', w: 'hero', a, draw: seg(draw, 0.15, 0.75), overshoot: 9 });
      // Filament: two stems from the base and a small loop open towards them.
      // Filament: two short splayed stems and a small loop open towards the base.
      const fil = [[-0.62 * R, -0.34 * R], [-0.22 * R, -0.17 * R], ...arcPts(0.24 * R, 225, 495, 0.0, 0), [-0.22 * R, 0.17 * R], [-0.62 * R, 0.34 * R]];
      S.path(fil, { c: 'ink', w: 'mark', wobble: 0.4, a, draw: seg(draw, 0.45, 0.9) });
      // Rays: 5 ticks of alternating length around the front.
      if (on > 0.02) {
        const grow = S.tw(on, 0, 0.6, 'out');
        [-60, -30, 0, 30, 60].forEach((ang, i) => {
          const r0 = 1.26 * R;
          const r1 = r0 + (i % 2 === 0 ? 0.5 : 0.28) * R * grow;
          const [x0, y0] = pol(r0, ang);
          const [x1, y1] = pol(r1, ang);
          S.line(x0, y0, x1, y1, { c: 'ink', w: 7, wobble: 0.3, a: a * clamp(on * 2, 0, 1) * seg(draw, 0.8, 1) });
        });
      }
    });
  });

  // ---------- photon {phase, c, len, amp, lambda} ----------
  // A sine wave under a smooth envelope (zero at both ends), hero width, solid arrowhead.
  // Centred on the origin, flying +x. `phase` (radians) scrolls the wave forward.
  Ink.part('photon', function (S, p, size) {
    const len = p.len != null ? p.len : (size || 220);
    const amp = p.amp != null ? p.amp : 32;
    const lambda = p.lambda != null ? p.lambda : len / 3.4;
    const phase = p.phase || 0;
    const c = p.c || 'c3';
    const { a, draw } = common(p);
    const head = clamp(amp * 0.95, 26, 44);
    const spread = head * 0.62;
    const x0 = -len / 2;
    const x1 = len / 2 - head * 0.85;
    const n = Math.max(24, Math.ceil((x1 - x0) / 4));
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const x = x0 + u * (x1 - x0);
      const env = Math.pow(Math.sin(Math.PI * u), 2);
      pts.push([x, -amp * env * Math.sin((2 * Math.PI * (x - x0)) / lambda - phase)]);
    }
    pts.push([len / 2 - head * 0.5, 0]);
    S.path(pts, { c, w: 'hero', wobble: 0.3, a, draw: seg(draw, 0, 0.85) });
    const tip = len / 2;
    S.poly([[tip - head, -spread], [tip, 0], [tip - head, spread]], {
      sharp: true, c, fc: c, fill: 'solid', w: 'mark', offX: 4, offY: 4, a: a * seg(draw, 0.75, 1),
    });
  });

  // ---------- atom {orbits, er, ea, c, cn, nr, r, trail, spin, ow, elive} ----------
  // orbits: radii in px (first solid ink, others dashed mute). er: the electron's orbit
  // radius (continuous, so a jump can animate), ea: its angle (screen degrees).
  // nr: nucleus radius, r: electron radius, trail: trail length in degrees, spin: +1 if
  // ea increases with time (the trail sits behind), ow: orbit pen width.
  // Old params still work: level (0..1 between the first two orbits), n1Angle (CCW deg).
  Ink.part('atom', function (S, p, size) {
    const s = size || 360;
    const orbits = p.orbits || [s * 0.24, s * 0.46];
    const c = p.c || 'c1';
    const cn = p.cn || 'c2';
    const { a, draw } = common(p);
    const nr = p.nr != null ? p.nr : s * 0.07;
    const erad = p.r != null ? p.r : Math.max(9, s * 0.035);
    const er = p.er != null ? p.er
      : S.mix(orbits[0], orbits[1] != null ? orbits[1] : orbits[0], clamp(p.level || 0, 0, 1));
    const ea = p.ea != null ? p.ea : (p.n1Angle != null ? -p.n1Angle : -35);
    orbits.forEach((r, i) => {
      S.circle(0, 0, r, i === 0
        ? { c: 'ink', w: p.ow || 'mark', a, draw: seg(draw, 0.1, 0.6), overshoot: 8 }
        : { c: 'mute', w: p.ow || 'guide', dash: [16, 12], a, draw: seg(draw, 0.25, 0.75), overshoot: 0 });
    });
    // Nucleus: bold disc, offset fill, a small highlight tick.
    S.circle(0, 0, nr, { c: 'ink', fc: cn, fill: 'solid', w: 'hero', a, draw: seg(draw, 0, 0.4), overshoot: 6 });
    S.arc(0, 0, nr * 0.6, 112, 162, { c: 'paper', w: Math.max(4, nr * 0.16), wobble: 0.2, a: a * seg(draw, 0.35, 0.55) });
    // Electron: tapering trail along its orbit, then the disc.
    const ae = a * seg(draw, 0.5, 0.8);
    if (ae > 0.005) {
      const span = p.trail != null ? p.trail : 60;
      const spin = p.spin != null ? Math.sign(p.spin) || 1 : 1;
      if (span > 1) {
        const N = 18, outer = [], inner = [];
        for (let k = 0; k <= N; k++) {
          const u = k / N;
          const th = ea - spin * span * u;
          const hw = erad * 0.62 * Math.pow(1 - u, 1.3);
          outer.push(pol(er + hw, th));
          inner.unshift(pol(er - hw, th));
        }
        S.poly([...outer, ...inner], { w: 0, fill: 'solid', fc: c, fillAlpha: 0.55, off: false, a: ae });
      }
      const [ex, ey] = pol(er, ea);
      S.circle(ex, ey, erad, { c: 'ink', fc: c, fill: 'solid', w: 'mark', overshoot: 0, wobble: 0.6, a: ae, live: p.elive });
    }
  });

  // ---------- dial {v, c} ----------
  // A round knob like a hi-fi control: scalloped edge (24 bumps) that turns with v, inner
  // face (shade, offset), thick pointer notch, outer scale arc over 270 deg with end ticks
  // and 3 mid ticks, and the arc from start to v drawn thick in c.
  const ARC0 = 135, ARC = 270; // screen degrees: start bottom-left, sweep clockwise over the top
  Ink.part('dial', function (S, p, size) {
    const R = (size || 200) / 2;
    const v = clamp(p.v != null ? p.v : 0.5, 0, 1);
    const c = p.c || 'c4';
    const { a, draw } = common(p);
    const av = ARC0 + ARC * v;
    const rs = 0.9 * R;
    S.path(arcPts(rs, ARC0, ARC0 + ARC), { c: 'mute', w: 'guide', wobble: 0.4, a, draw: seg(draw, 0.3, 0.8) });
    [0, 0.25, 0.5, 0.75, 1].forEach((k) => {
      const end = k === 0 || k === 1;
      const [x0, y0] = pol(end ? 0.8 * R : 0.84 * R, ARC0 + ARC * k);
      const [x1, y1] = pol(end ? 1.0 * R : 0.96 * R, ARC0 + ARC * k);
      S.line(x0, y0, x1, y1, { c: end ? 'ink' : 'mute', w: end ? 'mark' : 'guide', wobble: 0.2, a: a * seg(draw, 0.5, 0.9) });
    });
    if (v > 0.003) {
      S.path(arcPts(rs, ARC0, av), { c, w: 13, wobble: 0.5, a: a * seg(draw, 0.7, 1) });
    }
    // Knob body: scalloped edge, rotates with the value.
    const Rk = 0.7 * R;
    const body = [];
    for (let th = 0; th < 360; th += 2) {
      body.push(pol(Rk * (0.92 + 0.08 * Math.abs(Math.cos(12 * (th - av) * DEG))), th));
    }
    S.path(body, { closed: true, c: 'ink', w: 'hero', fill: 'solid', fc: 'paper2', wobble: 0.6, a, draw: seg(draw, 0, 0.6) });
    S.circle(0, 0, 0.66 * Rk, { c: 'ink', w: 'mark', fill: 'shade', fc: c, a, draw: seg(draw, 0.2, 0.7), overshoot: 0 });
    const [nx0, ny0] = pol(0.16 * Rk, av);
    const [nx1, ny1] = pol(0.96 * Rk, av);
    S.line(nx0, ny0, nx1, ny1, { c: 'ink', w: 13, wobble: 0.2, a: a * seg(draw, 0.6, 1) });
    S.dot(0, 0, 0.12 * Rk, { c: 'ink', fill: 'solid', a: a * seg(draw, 0.6, 1) });
  });

  // ---------- gauge {v, c} ----------
  // A round meter: ring, 7 ticks on a 270 deg arc, a shaded sweep from zero to the needle,
  // tapered needle with a pivot cap. Body and sweep are shade fills. v = 0 bottom-left, v = 1 bottom-right.
  Ink.part('gauge', function (S, p, size) {
    const R = (size || 240) / 2;
    const v = clamp(p.v != null ? p.v : 0.5, 0, 1);
    const c = p.c || 'c1';
    const { a, draw } = common(p);
    const av = ARC0 + ARC * v;
    S.circle(0, 0, 0.96 * R, { c: 'ink', w: 'hero', fill: 'shade', fc: p.bodyC || 'mute', a, draw: seg(draw, 0, 0.55), overshoot: 8 });
    S.circle(0, 0, 0.8 * R, { c: 'ink', w: 'mark', fill: 'solid', fc: 'paper', off: false, a, draw: seg(draw, 0.15, 0.65), overshoot: 0 });
    if (v > 0.003) {
      S.wedge(0, 0, 0.68 * R, -av, -ARC0, { w: 0, fill: 'shade', shadeFlat: 0.3, fc: c, a: a * seg(draw, 0.6, 1) });
    }
    for (let k = 0; k <= 6; k++) {
      const end = k === 0 || k === 6;
      const [x0, y0] = pol(end ? 0.56 * R : 0.62 * R, ARC0 + 45 * k);
      const [x1, y1] = pol(0.74 * R, ARC0 + 45 * k);
      S.line(x0, y0, x1, y1, { c: 'ink', w: end ? 'mark' : 'guide', wobble: 0.2, a: a * seg(draw, 0.45, 0.85) });
    }
    const [tx, ty] = pol(0.72 * R, av);
    const [bx, by] = pol(0.15 * R, av + 180);
    const [lx, ly] = pol(0.055 * R, av - 90);
    S.poly([[bx + lx, by + ly], [tx, ty], [bx - lx, by - ly]], { sharp: true, c: 'ink', fc: 'ink', fill: 'solid', w: 'guide', off: false, a: a * seg(draw, 0.6, 1) });
    S.circle(0, 0, 0.09 * R, { c: 'ink', fc: c, fill: 'solid', w: 'mark', off: false, overshoot: 0, a: a * seg(draw, 0.65, 1) });
  });

  // ---------- cuvette {w, h, tone, c, n, seed, level, wall, pr, wave} ----------
  // Glass box open at the top: thick walls (shaded glass), small lips, wavy liquid surface,
  // liquid tone fill (offset; the one data tone: density = concentration), n seeded particles. Particle k keeps its place as n grows
  // (best-candidate placement, k only depends on particles 0..k-1); n may be fractional:
  // particle k pops in as n passes k.
  const particleCache = new Map();
  function particles(seed, count) {
    let list = particleCache.get(seed);
    if (!list) particleCache.set(seed, (list = []));
    while (list.length < count) {
      const k = list.length;
      let best = null, bestD = -1;
      for (let m = 0; m < 24; m++) {
        const u = Ink.hash01(`pk${k}:${m}:u`, seed);
        const v = Ink.hash01(`pk${k}:${m}:v`, seed);
        let d = Infinity;
        for (const q of list) d = Math.min(d, Math.hypot(u - q[0], v - q[1]));
        if (d > bestD) { bestD = d; best = [u, v]; }
      }
      list.push(best);
    }
    return list;
  }
  // U-shaped wall outline: from (-X, top) down, round bottom corners, up to (X, top).
  function uPath(X, top, bot, r) {
    return [[-X, top], [-X, bot - r], ...arcPts(r, 180, 90, -X + r, bot - r), [X - r, bot], ...arcPts(r, 90, 0, X - r, bot - r), [X, top]];
  }
  Ink.part('cuvette', function (S, p, size) {
    const s = size || 300;
    const w = p.w != null ? p.w : s * 0.9;
    const h = p.h != null ? p.h : s;
    const c = p.c || 'c2';
    const { a, draw } = common(p);
    const t = p.wall != null ? p.wall : Math.max(12, w * 0.03);
    const X = w / 2, top = -h / 2, bot = h / 2;
    const r = Math.min(30, w * 0.07), ri = Math.max(6, r - t);
    const outer = uPath(X, top, bot, r);
    const inner = uPath(X - t, top, bot - t, ri);
    // Liquid
    const level = clamp(p.level != null ? p.level : 0.86, 0.05, 1);
    const ys = bot - t - level * (h - t);
    const wave = p.wave || 0;
    const surf = [];
    for (let i = 0; i <= 28; i++) {
      const u = i / 28;
      surf.push([-X + t + u * (w - 2 * t), ys + 4.5 * Math.sin(2 * Math.PI * 1.15 * u + 0.4 + wave) + 1.6 * Math.sin(2 * Math.PI * 2.7 * u - 1.3 + wave * 1.7)]);
    }
    const liquid = [...surf, ...uPath(X - t, ys, bot - t, ri).reverse()];
    S.poly(liquid, { w: 0, fill: p.tone || 'tone2', fc: c, a: a * seg(draw, 0.55, 0.9), wobble: 0.6 });
    // Particles
    const n = Math.max(0, p.n || 0);
    if (n > 0.01) {
      const pr = p.pr != null ? p.pr : 9;
      const list = particles(p.seed != null ? p.seed : 1, Math.ceil(n));
      const x0 = -X + t + pr + 8, x1 = X - t - pr - 8;
      const y0 = ys + pr + 14, y1 = bot - t - pr - 8;
      list.forEach(([u, v], k) => {
        const pop = clamp((n - k) * 2, 0, 1);
        if (pop <= 0.01) return;
        const rr = pr * S.tw(pop, 0, 1, 'back');
        S.dot(x0 + u * (x1 - x0), y0 + v * (y1 - y0), Math.max(0.5, rr), { c: 'ink', fill: 'solid', a: a * seg(draw, 0.8, 1) });
      });
    }
    S.path(surf, { c: 'ink', w: 'mark', wobble: 0.4, a, draw: seg(draw, 0.6, 1) });
    // Glass walls: shaded band, hero outer edge, mark inner edge, lips at the top.
    S.poly([...outer, ...inner.slice().reverse()], { w: 0, fill: 'shade', fc: 'mute', a: a * seg(draw, 0.3, 0.8), wobble: 0.5 });
    S.path(outer, { c: 'ink', w: 'hero', a, draw: seg(draw, 0, 0.6) });
    S.path(inner, { c: 'ink', w: 'mark', a, draw: seg(draw, 0.15, 0.7) });
    const lip = Math.max(12, t * 1.1);
    S.line(-X - lip, top, -X + t, top, { c: 'ink', w: 'hero', wobble: 0.3, a: a * seg(draw, 0.55, 0.75) });
    S.line(X - t, top, X + lip, top, { c: 'ink', w: 'hero', wobble: 0.3, a: a * seg(draw, 0.55, 0.75) });
  });

  // ---------- wheel {angle, c, spokes, tyre, tread, sheen} ----------
  // Rubber tyre ring (solid, dark-aware), mute sheen arc, rim, spokes, hub in c, and a marked spoke + valve
  // dot in c3 so the rotation is visible. angle: screen degrees. tyre: colour token (default 'rubber', the
  // palette-derived tyre colour; never 'ink', which is cream on dark palettes). tread: true adds 40 tread
  // ticks that turn with angle. sheen: false drops the sidewall arc.
  // Tyre token: 'rubber' once Ink.resolveColor knows it; until then the same colour as a data token,
  // derived from the palette (dark: paper2 toward DEEP; light: ink toward paper2).
  function tyreToken(S, tok) {
    try { Ink.resolveColor(S.pal, tok); return tok; } catch (e) { /* not registered yet */ }
    const pal = S.pal || {};
    const mixH = Ink.riso && Ink.riso.mixHex;
    if (!mixH || !pal.paper2 || typeof S.data !== 'function') return 'ink';
    const hex = pal.dark ? mixH(pal.paper2, Ink.riso.DEEP || pal.paper, 0.55) : mixH(pal.ink, pal.paper2, 0.18);
    return S.data(hex);
  }
  Ink.part('wheel', function (S, p, size) {
    const R = (size || 220) / 2;
    const ang = p.angle || 0;
    const nS = Math.max(3, p.spokes || 6);
    const c = p.c || 'c4';
    const { a, draw } = common(p);
    const ring = (r) => arcPts(r, 0, 360).slice(0, -1);
    const tyre = tyreToken(S, p.tyre || 'rubber');
    S.poly([...ring(0.96 * R), ring(0.96 * R)[0], ring(0.76 * R)[0], ...ring(0.76 * R).reverse()], { w: 0, fill: 'solid', fc: tyre, fillAlpha: 0.94, a: a * seg(draw, 0.4, 0.8), wobble: 0.4 });
    if (p.tread) {
      for (let k = 0; k < 40; k++) {
        const th = ang + (360 * k) / 40;
        const [t0x, t0y] = pol(0.90 * R, th);
        const [t1x, t1y] = pol(0.955 * R, th + 2);
        S.line(t0x, t0y, t1x, t1y, { c: 'mute', w: 3, wobble: 0, off: false, a: 0.55 * a * seg(draw, 0.5, 0.9) });
      }
    }
    if (p.sheen !== false) S.path(arcPts(0.87 * R, 200, 290), { c: 'mute', w: 5, a: 0.7 * a * seg(draw, 0.5, 0.9), wobble: 0.2 });
    S.circle(0, 0, 0.96 * R, { c: 'ink', w: 'hero', a, draw: seg(draw, 0, 0.5), overshoot: 8 });
    S.circle(0, 0, 0.76 * R, { c: 'ink', w: 'mark', a, draw: seg(draw, 0.1, 0.6), overshoot: 0 });
    S.circle(0, 0, 0.66 * R, { c: 'ink', w: 'mark', a, draw: seg(draw, 0.2, 0.7), overshoot: 0 });
    for (let k = 0; k < nS; k++) {
      const th = ang + (360 * k) / nS;
      const [x0, y0] = pol(0.16 * R, th);
      const [x1, y1] = pol(0.66 * R, th);
      S.line(x0, y0, x1, y1, k === 0
        ? { c: 'c3', w: 'hero', wobble: 0.3, a, draw: seg(draw, 0.4, 0.9) }
        : { c: 'ink', w: 'mark', wobble: 0.3, a, draw: seg(draw, 0.4, 0.9) });
    }
    S.circle(0, 0, 0.16 * R, { c: 'ink', fc: c, fill: 'solid', w: 'mark', overshoot: 0, a, draw: seg(draw, 0.5, 0.9) });
    const [vx, vy] = pol(0.86 * R, ang);
    S.dot(vx, vy, Math.max(6, 0.06 * R), { c: 'ink', fc: 'c3', fill: 'solid', w: 3, a: a * seg(draw, 0.8, 1) });
  });

  // ---------- ladder {levels:[{y, math}], at, c, w, size, rr} ----------
  // One rail, rungs (y in part coordinates: place the part at y = 0 to use stage y), math
  // labels left of the rungs, a rider dot at `at` (a continuous level index). Old form:
  // levels as numbers 0..1 (fractions of size, bottom to top).
  Ink.part('ladder', function (S, p, size) {
    const s = size || 220;
    const raw = Array.isArray(p.levels) && p.levels.length ? p.levels : [0.15, 0.5, 0.85];
    const lv = raw.map((L) => (typeof L === 'number' ? { y: s * 0.42 - clamp(L, 0, 1) * s * 0.84 } : L));
    const at = clamp(p.at != null ? p.at : 0, 0, lv.length - 1);
    const c = p.c || 'c1';
    const rw = p.w != null ? p.w : s * 0.72;
    const { a, draw } = common(p);
    const ys = lv.map((L) => L.y);
    S.line(0, Math.min(...ys) - 40, 0, Math.max(...ys) + 40, { c: 'mute', w: 'mark', a, draw: seg(draw, 0, 0.6) });
    lv.forEach((L, i) => {
      const act = Math.abs(at - i) < 0.5;
      S.line(-rw / 2, L.y, rw / 2, L.y, { c: act ? c : 'ink', w: act ? 'hero' : 'mark', a, draw: seg(draw, 0.2 + 0.1 * i, 0.7 + 0.1 * i) });
      if (L.math) {
        S.math(-rw / 2 - 26, L.y, L.math, { size: p.size || 56, anchor: 'end', c: act ? c : 'ink', a: a * seg(draw, 0.5, 1) });
      }
    });
    const i0 = Math.min(lv.length - 2, Math.floor(at));
    const yr = lv.length > 1 ? S.mix(ys[Math.max(0, i0)], ys[Math.max(0, i0) + 1], at - Math.max(0, i0)) : ys[0];
    S.circle(0, yr, p.rr || 18, { c: 'ink', fc: c, fill: 'solid', w: 'mark', overshoot: 0, offX: 5, offY: 5, a: a * seg(draw, 0.6, 1) });
  });
})(typeof window !== 'undefined' ? window : globalThis);
