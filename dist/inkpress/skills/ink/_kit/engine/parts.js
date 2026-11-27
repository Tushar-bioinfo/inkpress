(function (global) {
  'use strict';

  // Parts v3: the starter-kit prop library. Every part is drawn with the house pens only: soft 4B pencil
  // outlines (pen: '4b', reg: true by default) and crayon colouring-in (fill: 'crayon'), so it follows look
  // and palette. Paper knockouts (bulb glass, knob faces, jar glass) stay flat paper so nothing shows through.
  //
  // Common params (every part): c (main colour), a (alpha), draw (0..1 staged draw-on), and focus:
  //   live: 0..1        whole-part focus (every foreground stroke / fill lights)
  //   focus: 'needle' | ['needle', 'arc']   local spotlight: matching sub-pieces light, the rest dim once (theme dim, or `dim`)
  //   spot: ctx.spot    video focus: each sub-piece resolves its style via spot(key, style) ('prefix:key' with prefix)
  //   pen / reg / fill  override the 4B pencil, the registered fill and the main body fill (old looks still work)
  // Ink.partsMeta[name].subKeys lists the exact sub-piece keys of every part.
  // Angles inside parts are SCREEN degrees: clockwise from +x (y points down), so 90 = straight down.

  const Ink = (global.Ink = global.Ink || {});
  const DEG = Math.PI / 180;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const mix = (a, b, t) => a + (b - a) * t;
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
  const ellPts = (rx, ry, a0, a1, cx, cy) => {
    const n = Math.max(8, Math.ceil(Math.abs(a1 - a0) / 6));
    const out = [];
    for (let i = 0; i <= n; i++) {
      const th = (a0 + ((a1 - a0) * i) / n) * DEG;
      out.push([cx + rx * Math.cos(th), cy + ry * Math.sin(th)]);
    }
    return out;
  };
  // Deterministic 0..1 jitter (no Math.random: every frame and every render is identical).
  const jit = (i, salt) => {
    let h = (Math.imul((i + 1) | 0, 2654435761) ^ Math.imul((salt + 7) | 0, 40503)) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const num = (v, d) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);
  const common = (p) => ({ a: num(p.a, 1), draw: clamp(num(p.draw, 1), 0, 1) });

  // ---------- focus helper (one for every part) ----------
  // sub(key, style) -> the style for one named sub-piece. key may be an array (a piece with several names,
  // e.g. ['card:1', 'active']); every indexed key 'card:1' also answers its bare family 'card'. style.grp
  // names the piece's focus group (all pieces of one card share 'item:1'); it is stripped from the style.
  // style.a is the piece's local alpha (staging); the part alpha is applied here.
  //   spot mode  : p.spot([grp, ...keys, ...families], style)  (video ctx.spot: live, dim, focus group, rank);
  //                with prefix every key is 'prefix:key' and the bare prefix is added (focus the whole part)
  //   focus mode : matching key -> live 1 (or p.live), others -> live 0 at full alpha, so engine/ink.js dims
  //                them ONCE to the theme focus dim (0.20 Rose / 0.42 Night). An explicit numeric p.dim is
  //                applied here instead, with dimExempt + _spotDimmed so ink.js never dims it a second time.
  //   live mode  : live = p.live on every foreground piece
  //   resting    : no live key (inherits the surrounding group, 0 by default), full alpha
  // sub.paper(style): a structural paper knockout (never lit, never dims, full alpha).
  // sub.quiet(key, style): a piece that dims with its key but never lights (paper highlights).
  function focusList(f) {
    if (f == null || f === false || f === '') return null;
    const arr = Array.isArray(f) ? f : String(f).split(/[\s,|]+/);
    const out = arr.map((x) => String(x).trim()).filter(Boolean);
    return out.length ? out : null;
  }
  function keyHit(keys, list) {
    for (const k of keys) {
      for (const f of list) {
        if (f === k || k.indexOf(f + ':') === 0) return true;
        if (f.length > 1 && f[f.length - 1] === '*' && k.indexOf(f.slice(0, -1)) === 0) return true;
      }
    }
    return false;
  }
  // [grp, ...keys, ...bare families], de-duplicated, order kept (the first key names the focus group).
  function expandKeys(key, grp) {
    const raw = (Array.isArray(key) ? key : [key]).filter((k) => k != null && k !== '').map(String);
    const out = [];
    const add = (k) => { if (k && out.indexOf(k) < 0) out.push(k); };
    if (grp != null && grp !== '') add(String(grp));
    raw.forEach(add);
    raw.forEach((k) => { const i = k.indexOf(':'); if (i > 0) add(k.slice(0, i)); });
    return { raw, all: out };
  }
  function makeSub(p, partCtx) {
    const a = num(p.a, 1);
    const spot = typeof p.spot === 'function' ? p.spot : null;
    const pre = p.prefix != null && p.prefix !== '' ? String(p.prefix) : '';
    const list = focusList(p.focus);
    const dimExplicit = typeof p.dim === 'number' && Number.isFinite(p.dim);
    const dimK = dimExplicit ? clamp(p.dim, 0, 1) : 1;
    const hasLive = p.live !== undefined && p.live !== null;
    const live = p.live === true ? 1 : p.live === false ? 0 : clamp(Number(p.live) || 0, 0, 1);
    const spotKeys = (all) => {
      if (!pre) return all;
      const keys = all.map((k) => pre + ':' + k);
      // Video spot strips one asset ID. Keep the short keys first for the existing focus groups.
      const scoped = pre === partCtx?.partId && spot === partCtx.spot ? keys.map((k) => pre + ':' + k) : [];
      return keys.concat(pre, scoped);
    };
    function sub(key, style) {
      const b = { ...(style || {}) };
      const grp = b.grp;
      delete b.grp;
      const { raw, all } = expandKeys(key, grp);
      const st = { ...b, a: a * num(b.a, 1), subKey: raw[0] };
      if (spot) {
        const sk = spotKeys(all);
        const out = spot(sk.length === 1 ? sk[0] : sk, st);
        return out && typeof out === 'object' ? { ...st, ...out, subKey: raw[0] } : st;
      }
      if (list) {
        if (keyHit(all, list)) st.live = hasLive && live > 0 ? live : 1;
        else {
          st.live = 0;
          if (dimExplicit) {
            st.a *= dimK;
            st.dimExempt = true;
            st._spotDimmed = true;
          } else if (p.dim === false) {
            st.dimExempt = true;
          }
        }
        return st;
      }
      if (hasLive) st.live = live;
      return st;
    }
    sub.paper = (style) => {
      const b = { ...(style || {}) };
      delete b.grp;
      return { ...b, a: a * num(b.a, 1), live: 0, dim: false, isKnockout: true, subKey: 'paper' };
    };
    sub.quiet = (key, style) => {
      const out = sub(key, style);
      if (out.live !== undefined) out.live = 0;
      out.subQuiet = true;
      return out;
    };
    sub.lit = (key) => {
      const { all } = expandKeys(key);
      if (spot) {
        const sk = spotKeys(all);
        const out = spot(sk.length === 1 ? sk[0] : sk, {});
        return Boolean(out && Number(out.live) > 0.05);
      }
      if (list) return keyHit(all, list);
      return hasLive && live > 0.05;
    };
    return sub;
  }

  // ---------- registry ----------
  const META = {};
  const COMMON_PARAMS = Object.freeze(['c', 'a', 'draw', 'live', 'focus', 'dim', 'spot', 'prefix', 'pen', 'reg', 'fill', 'id']);
  function define(name, meta, body) {
    const make = (alias) => {
      const fn = function (S, p0, size) {
        const p = p0 || {};
        const sub = makeSub(p, S._partFocusCtx);
        const g = { pen: p.pen !== undefined ? p.pen : '4b', reg: p.reg != null ? Boolean(p.reg) : true };
        S.g(g, () => body(S, p, size, sub, alias));
      };
      fn.use = meta.use;
      fn.subKeys = meta.subKeys.slice();
      return fn;
    };
    const names = [name].concat(meta.aliases || []);
    let main = null;
    for (const n of names) {
      const fn = make(n);
      if (n === name) main = fn;
      Ink.part(n, fn, { use: meta.use });
      META[n] = Object.freeze({
        name: n,
        aliasOf: n === name ? null : name,
        aliases: Object.freeze((meta.aliases || []).slice()),
        use: meta.use,
        subKeys: Object.freeze(meta.subKeys.slice()),
        params: Object.freeze(meta.params.slice()),
        defaults: Object.freeze({ ...(meta.defaults || {}), ...((meta.aliasDefaults && meta.aliasDefaults[n]) || {}) }),
      });
    }
    return main;
  }

  // ---------- medallion {c, fill, ringC, sticker, stickerC, stickerScale, stickerDx, stickerDy, flip} ----------
  define('medallion', {
    use: 'round badge: crayon disc, dashed 4B ring, optional sticker',
    subKeys: ['disc', 'ring', 'sticker'],
    params: ['c', 'fill', 'ringC', 'sticker', 'stickerC', 'stickerScale', 'stickerDx', 'stickerDy', 'flip'],
    defaults: { c: 'c1', fill: 'crayon', ringC: 'ink' },
  }, function (S, p, size, sub) {
    const sz = size || 84;
    const r = sz * 0.5;
    const c = p.c || 'c1';
    const { draw } = common(p);
    const ringW = Math.max(3, Math.min(6, sz * 0.055));
    S.circle(0, 0, r * 0.84, sub('disc', {
      c, fc: c, fill: p.fill || 'crayon', w: 0, draw, overshoot: 0, wobble: 0.4, id: p.id ? p.id + '-disc' : undefined,
    }));
    S.circle(0, 0, r, sub('ring', {
      c: p.ringC || 'ink', w: ringW, dash: [Math.max(8, r * 0.30), Math.max(6, r * 0.21)],
      draw, overshoot: 0, wobble: 0.4, id: p.id ? p.id + '-ring' : undefined,
    }));
    if (p.sticker) {
      S.sticker(p.sticker, p.stickerDx || 0, p.stickerDy || 0, sz * (p.stickerScale || 0.8), sub('sticker', {
        c: p.stickerC || c, a: seg(draw, 0.4, 1), flip: Boolean(p.flip),
        offX: Math.min(8, r * 0.07), offY: Math.min(8, r * 0.07),
      }));
    }
  });

  // ---------- lamp {on, c, dir, baseC} ----------
  // Round glass bulb (paper knockout, crayon light in c arriving with `on`), small open filament loop,
  // ribbed crayon base behind, 5 ray ticks and a crayon wash halo when on.
  define('lamp', {
    use: 'light source: bulb that turns on (on 0..1), rays, base',
    subKeys: ['base', 'bulb', 'filament', 'rays'],
    params: ['on', 'c', 'dir', 'baseC', 'fill'],
    defaults: { on: 1, c: 'c3', dir: 'right', baseC: 'c4' },
  }, function (S, p, size, sub) {
    const R = (size || 220) / 3.5;
    const on = clamp(num(p.on, 1), 0, 1);
    const c = p.c || 'c3';
    const { draw } = common(p);
    const DIRS = { right: 0, down: 90, left: 180, up: -90 };
    const rot = num(typeof p.dir === 'number' ? p.dir : DIRS[p.dir], 0);
    S.g({ rot }, () => {
      const halo = S.tw(on, 0.5, 1, 'out');
      if (halo > 0.01) {
        S.circle(0, 0, R * (1.22 + 0.3 * halo), sub('rays', { w: 0, fill: 'crayon', wash: true, fc: c, a: halo * seg(draw, 0.6, 1), overshoot: 0 }));
      }
      // Base (behind the bulb): rounded block, crayon body, two ribs.
      const bx = -1.74 * R, bw = 1.02 * R, bh = 1.1 * R;
      S.rect(bx, -bh / 2, bw, bh, sub('base', { r: 0.18 * R, c: 'ink', fc: p.baseC || 'c4', fill: p.fill || 'crayon', w: 'hero', draw: seg(draw, 0, 0.5) }));
      for (const k of [0.34, 0.62]) {
        S.line(bx + bw * k, -bh / 2 + 7, bx + bw * k, bh / 2 - 7, sub('base', { c: 'ink', w: 'mark', wobble: 0.3, draw: seg(draw, 0.35, 0.65) }));
      }
      // Bulb: opaque glass (paper2 knockout), crayon light in c, 4B outline.
      S.circle(0, 0, R, sub.paper({ w: 0, fill: 'solid', fc: 'paper2', a: seg(draw, 0.2, 0.5), overshoot: 0 }));
      if (on > 0.01) {
        S.circle(0, 0, R * 0.98, sub('bulb', { w: 0, fill: 'crayon', fc: c, a: on * seg(draw, 0.5, 0.9), overshoot: 0 }));
      }
      S.circle(0, 0, R, sub('bulb', { c: 'ink', w: 'hero', draw: seg(draw, 0.15, 0.75), overshoot: 9 }));
      // Filament: two short splayed stems and a small loop open towards the base.
      const fil = [[-0.62 * R, -0.34 * R], [-0.22 * R, -0.17 * R], ...arcPts(0.24 * R, 225, 495, 0.0, 0), [-0.22 * R, 0.17 * R], [-0.62 * R, 0.34 * R]];
      S.path(fil, sub('filament', { c: 'ink', w: 'mark', wobble: 0.4, draw: seg(draw, 0.45, 0.9) }));
      // Rays: 5 ticks of alternating length around the front.
      if (on > 0.02) {
        const grow = S.tw(on, 0, 0.6, 'out');
        [-60, -30, 0, 30, 60].forEach((ang, i) => {
          const r0 = 1.26 * R;
          const r1 = r0 + (i % 2 === 0 ? 0.5 : 0.28) * R * grow;
          const [x0, y0] = pol(r0, ang);
          const [x1, y1] = pol(r1, ang);
          S.line(x0, y0, x1, y1, sub('rays', { c: 'ink', w: 7, wobble: 0.3, a: clamp(on * 2, 0, 1) * seg(draw, 0.8, 1) }));
        });
      }
    });
  });

  // ---------- photon {phase, c, len, amp, lambda} ----------
  // A sine wave under a smooth envelope (zero at both ends), 4B hero line, crayon arrowhead.
  // Centred on the origin, flying +x. `phase` (radians) scrolls the wave forward.
  define('photon', {
    use: 'travelling wave packet with an arrowhead (phase scrolls it)',
    subKeys: ['wave', 'head'],
    params: ['phase', 'c', 'len', 'amp', 'lambda', 'fill'],
    defaults: { c: 'c3', amp: 32, phase: 0 },
  }, function (S, p, size, sub) {
    const len = Math.max(40, num(p.len, size || 220));
    const amp = num(p.amp, 32);
    const lam0 = num(p.lambda, len / 3.4);
    const lambda = lam0 > 0.5 ? lam0 : len / 3.4;   // lambda <= 0 or non-finite: back to the default
    const phase = num(p.phase, 0);
    const c = p.c || 'c3';
    const { draw } = common(p);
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
    S.path(pts, sub('wave', { c, w: 'hero', wobble: 0.3, draw: seg(draw, 0, 0.85) }));
    const tip = len / 2;
    S.poly([[tip - head, -spread], [tip, 0], [tip - head, spread]], sub('head', {
      sharp: true, c, fc: c, fill: p.fill || 'crayon', w: 'mark', a: seg(draw, 0.75, 1),
    }));
  });

  // ---------- atom {orbits, er, ea, c, cn, nr, r, trail, spin, ow, elive} ----------
  // orbits: radii in px (first solid ink, others dashed mute). er: the electron's orbit radius (continuous,
  // so a jump can animate), ea: its angle (screen degrees). nr: nucleus radius, r: electron radius,
  // trail: trail length in degrees, spin: +1 if ea increases with time (the trail sits behind), ow: orbit
  // pen width, elive: the electron's own live value. Old params still work: level (0..1 between the first
  // two orbits), n1Angle (CCW deg).
  define('atom', {
    use: 'nucleus with orbit rings and one electron (er, ea move it)',
    subKeys: ['orbits', 'nucleus', 'electrons'],
    params: ['orbits', 'er', 'ea', 'c', 'cn', 'nr', 'r', 'trail', 'spin', 'ow', 'elive', 'level', 'n1Angle'],
    defaults: { c: 'c1', cn: 'c2', trail: 60, spin: 1 },
  }, function (S, p, size, sub) {
    const s = size || 360;
    // Orbits: finite positive radii only; an explicit empty list draws no rings (the electron still sits at er).
    const orbits = (Array.isArray(p.orbits) ? p.orbits : [s * 0.24, s * 0.46]).map(Number).filter((r) => Number.isFinite(r) && r > 0);
    const c = p.c || 'c1';
    const cn = p.cn || 'c2';
    const { draw } = common(p);
    const nr = Math.max(1, num(p.nr, s * 0.07));
    const erad = Math.max(1, num(p.r, Math.max(9, s * 0.035)));
    const o0 = orbits.length ? orbits[0] : s * 0.35;
    const er = Math.max(0, num(p.er, mix(o0, orbits[1] != null ? orbits[1] : o0, clamp(num(p.level, 0), 0, 1))));
    const ea = num(p.ea, p.n1Angle != null ? -num(p.n1Angle, 35) : -35);
    orbits.forEach((r, i) => {
      S.circle(0, 0, r, sub(['orbits', 'orbit:' + i], i === 0
        ? { c: 'ink', w: p.ow || 'mark', draw: seg(draw, 0.1, 0.6), overshoot: 8 }
        : { c: 'mute', w: p.ow || 'guide', dash: [16, 12], draw: seg(draw, 0.25, 0.75), overshoot: 0 }));
    });
    // Nucleus: crayon disc, 4B outline, a small paper highlight tick.
    S.circle(0, 0, nr, sub('nucleus', { c: 'ink', fc: cn, fill: p.fill || 'crayon', w: 'hero', draw: seg(draw, 0, 0.4), overshoot: 6 }));
    S.arc(0, 0, nr * 0.6, 112, 162, sub.quiet('nucleus', { c: 'paper', w: Math.max(4, nr * 0.16), wobble: 0.2, a: seg(draw, 0.35, 0.55) }));
    // Electron: tapering crayon trail along its orbit, then the disc.
    const ae = seg(draw, 0.5, 0.8);
    if (ae > 0.005) {
      const span = num(p.trail, 60);
      const spin = Math.sign(num(p.spin, 1)) || 1;
      const eSt = (st) => {
        const out = sub('electrons', st);
        if (p.elive != null && !p.spot && !p.focus) out.live = p.elive;
        return out;
      };
      if (span > 1) {
        const N = 18, outer = [], inner = [];
        for (let k = 0; k <= N; k++) {
          const u = k / N;
          const th = ea - spin * span * u;
          const hw = erad * 0.62 * Math.pow(1 - u, 1.3);
          outer.push(pol(er + hw, th));
          inner.unshift(pol(er - hw, th));
        }
        S.poly([...outer, ...inner], eSt({ w: 0, fill: 'crayon', wash: true, fc: c, a: ae }));
      }
      const [ex, ey] = pol(er, ea);
      S.circle(ex, ey, erad, eSt({ c: 'ink', fc: c, fill: p.fill || 'crayon', w: 'mark', overshoot: 0, wobble: 0.4, a: ae }));
    }
  });

  // ---------- dial {v | value, c} ----------
  // A round knob like a hi-fi control: softly scalloped edge (18 low bumps) that turns with v, crayon inner face,
  // thick pointer notch, outer scale arc over 270 deg with end ticks and 3 mid ticks, and the arc from start
  // to v drawn thick in c.
  const ARC0 = 135, ARC = 270; // screen degrees: start bottom-left, sweep clockwise over the top
  define('dial', {
    use: 'knob with a value arc (v 0..1): a setting you turn',
    subKeys: ['ring', 'face', 'ticks', 'arc', 'needle', 'hub'],
    params: ['v', 'value', 'c', 'fill'],
    defaults: { v: 0.5, c: 'c4' },
  }, function (S, p, size, sub) {
    const R = (size || 200) / 2;
    const v = clamp(num(p.v != null ? p.v : p.value, 0.5), 0, 1);
    const c = p.c || 'c4';
    const { draw } = common(p);
    const av = ARC0 + ARC * v;
    const rs = 0.9 * R;
    S.path(arcPts(rs, ARC0, ARC0 + ARC), sub('ticks', { c: 'mute', w: 'guide', wobble: 0.4, draw: seg(draw, 0.3, 0.8) }));
    [0, 0.25, 0.5, 0.75, 1].forEach((k) => {
      const end = k === 0 || k === 1;
      const [x0, y0] = pol(end ? 0.8 * R : 0.84 * R, ARC0 + ARC * k);
      const [x1, y1] = pol(end ? 1.0 * R : 0.96 * R, ARC0 + ARC * k);
      S.line(x0, y0, x1, y1, sub('ticks', { c: end ? 'ink' : 'mute', w: end ? 'mark' : 'guide', wobble: 0.2, a: seg(draw, 0.5, 0.9) }));
    });
    if (v > 0.003) {
      S.path(arcPts(rs, ARC0, av), sub('arc', { c, w: 13, wobble: 0.4, a: seg(draw, 0.7, 1) }));
    }
    // Knob body: scalloped edge, rotates with the value (paper knockout + 4B outline).
    const Rk = 0.7 * R;
    const body = [];
    for (let th = 0; th < 360; th += 2) {
      body.push(pol(Rk * (0.955 + 0.045 * Math.abs(Math.cos(9 * (th - av) * DEG))), th));
    }
    S.path(body, sub.paper({ closed: true, w: 0, fill: 'solid', fc: 'paper2', wobble: 0.4, a: seg(draw, 0, 0.4) }));
    S.path(body, sub('ring', { closed: true, c: 'ink', w: 'hero', wobble: 0.4, draw: seg(draw, 0, 0.6) }));
    S.circle(0, 0, 0.66 * Rk, sub('face', { c: 'ink', w: 'mark', fill: p.fill || 'crayon', fc: c, draw: seg(draw, 0.2, 0.7), overshoot: 0 }));
    const [nx0, ny0] = pol(0.16 * Rk, av);
    const [nx1, ny1] = pol(0.96 * Rk, av);
    S.line(nx0, ny0, nx1, ny1, sub('needle', { c: 'ink', w: 13, wobble: 0.2, a: seg(draw, 0.6, 1) }));
    S.circle(0, 0, 0.12 * Rk, sub('hub', { c: 'ink', fc: 'ink', fill: 'solid', w: 'guide', overshoot: 0, a: seg(draw, 0.6, 1) }));
  });

  // ---------- gauge {v | value, c, bodyC, threshold, thresholdC} ----------
  // A round meter: crayon frame ring around a paper face, 7 ticks on a 270 deg arc, a crayon sweep from
  // zero to the needle, tapered needle with a pivot cap, optional threshold mark. v = 0 bottom-left, 1 bottom-right.
  define('gauge', {
    use: 'meter reading a value (v 0..1), optional threshold mark',
    subKeys: ['frame', 'fill', 'ticks', 'needle', 'threshold'],
    params: ['v', 'value', 'c', 'bodyC', 'threshold', 'thresholdC', 'fill'],
    defaults: { v: 0.5, c: 'c1', bodyC: 'mute', thresholdC: 'c3' },
  }, function (S, p, size, sub) {
    const R = (size || 240) / 2;
    const v = clamp(num(p.v != null ? p.v : p.value, 0.5), 0, 1);
    const c = p.c || 'c1';
    const { draw } = common(p);
    const av = ARC0 + ARC * v;
    const ring = (r) => arcPts(r, 0, 360).slice(0, -1);
    const rO = ring(0.96 * R), rI = ring(0.8 * R);
    S.poly([...rO, rO[0], rI[0], ...rI.reverse()], sub('frame', { w: 0, fill: p.fill || 'crayon', fc: p.bodyC || 'mute', a: seg(draw, 0.2, 0.7) }));
    S.circle(0, 0, 0.8 * R, sub.paper({ w: 0, fill: 'solid', fc: 'paper', a: seg(draw, 0.15, 0.5), overshoot: 0 }));
    S.circle(0, 0, 0.96 * R, sub('frame', { c: 'ink', w: 'hero', draw: seg(draw, 0, 0.55), overshoot: 8 }));
    S.circle(0, 0, 0.8 * R, sub('frame', { c: 'ink', w: 'mark', draw: seg(draw, 0.15, 0.65), overshoot: 0 }));
    if (v > 0.003) {
      S.wedge(0, 0, 0.68 * R, -av, -ARC0, sub('fill', { w: 0, fill: 'crayon', fc: c, wobble: 0.3, a: seg(draw, 0.6, 1) }));
    }
    for (let k = 0; k <= 6; k++) {
      const end = k === 0 || k === 6;
      const [x0, y0] = pol(end ? 0.56 * R : 0.62 * R, ARC0 + 45 * k);
      const [x1, y1] = pol(0.74 * R, ARC0 + 45 * k);
      S.line(x0, y0, x1, y1, sub('ticks', { c: 'ink', w: end ? 'mark' : 'guide', wobble: 0.2, a: seg(draw, 0.45, 0.85) }));
    }
    if (p.threshold != null) {
      const at = ARC0 + ARC * clamp(num(p.threshold, 0), 0, 1);
      const [x0, y0] = pol(0.5 * R, at);
      const [x1, y1] = pol(0.86 * R, at);
      S.line(x0, y0, x1, y1, sub('threshold', { c: p.thresholdC || 'c3', w: 'hero', wobble: 0.2, a: seg(draw, 0.55, 0.9) }));
    }
    const [tx, ty] = pol(0.72 * R, av);
    const [bx, by] = pol(0.15 * R, av + 180);
    const [lx, ly] = pol(0.055 * R, av - 90);
    S.poly([[bx + lx, by + ly], [tx, ty], [bx - lx, by - ly]], sub('needle', { sharp: true, c: 'ink', fc: 'ink', fill: 'solid', w: 'guide', a: seg(draw, 0.6, 1) }));
    S.circle(0, 0, 0.09 * R, sub('needle', { c: 'ink', fc: c, fill: 'crayon', w: 'mark', overshoot: 0, a: seg(draw, 0.65, 1) }));
  });

  // ---------- cuvette {w, h, tone, c, n, seed, level, wall, pr, wave, beam, beamC} ----------
  // Glass box open at the top: thick crayon glass walls, small lips, wavy liquid surface (meniscus), crayon
  // liquid in c (or a halftone `tone`: density = concentration), n seeded particles, optional light beam.
  // Particle k keeps its place as n grows (best-candidate placement, k only depends on particles 0..k-1);
  // n may be fractional: particle k pops in as n passes k.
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
    const rr = Math.max(0.5, Math.min(r, (bot - top) * 0.95));
    return [[-X, top], [-X, bot - rr], ...arcPts(rr, 180, 90, -X + rr, bot - rr), [X - rr, bot], ...arcPts(rr, 90, 0, X - rr, bot - rr), [X, top]];
  }
  define('cuvette', {
    use: 'glass sample cell with liquid, particles and an optional beam',
    subKeys: ['vessel', 'liquid', 'particles', 'beam', 'meniscus'],
    params: ['w', 'h', 'tone', 'c', 'n', 'seed', 'level', 'wall', 'pr', 'wave', 'beam', 'beamC', 'fill'],
    defaults: { c: 'c2', level: 0.86, n: 0, pr: 9, seed: 1, beamC: 'c3' },
  }, function (S, p, size, sub) {
    const s = size || 300;
    const w = Math.max(40, num(p.w, s * 0.86));
    const h = Math.max(40, num(p.h, s * 0.82));     // proportional to the other parts: its base clears a label below
    const c = p.c || 'c2';
    const { draw } = common(p);
    const t = clamp(num(p.wall, Math.max(12, w * 0.03)), 2, w * 0.25);
    const X = w / 2, top = -h / 2, bot = h / 2;
    const r = Math.min(30, w * 0.07), ri = Math.max(6, r - t);
    const outer = uPath(X, top, bot, r);
    const inner = uPath(X - t, top, bot - t, ri);
    // Liquid
    const level = clamp(num(p.level, 0.86), 0.05, 1);
    const ys = bot - t - level * (h - t);
    const wave = num(p.wave, 0);
    const surf = [];
    for (let i = 0; i <= 28; i++) {
      const u = i / 28;
      surf.push([-X + t + u * (w - 2 * t), ys + 4.5 * Math.sin(2 * Math.PI * 1.15 * u + 0.4 + wave) + 1.6 * Math.sin(2 * Math.PI * 2.7 * u - 1.3 + wave * 1.7)]);
    }
    const liquid = [...surf, ...uPath(X - t, ys, bot - t, ri).reverse()];
    S.poly(liquid, sub('liquid', { w: 0, fill: p.tone || p.fill || 'crayon', fc: c, a: seg(draw, 0.55, 0.9), wobble: 0.4 }));
    // Particles
    const n = Math.max(0, num(p.n, 0));
    if (n > 0.01) {
      const pr = Math.max(1, num(p.pr, 9));
      const list = particles(num(p.seed, 1), Math.ceil(n));
      const x0 = -X + t + pr + 8, x1 = X - t - pr - 8;
      const y0 = ys + pr + 14, y1 = bot - t - pr - 8;
      list.forEach(([u, v], k) => {
        const pop = clamp((n - k) * 2, 0, 1);
        if (pop <= 0.01) return;
        const rr = pr * S.tw(pop, 0, 1, 'back');
        S.dot(x0 + u * (x1 - x0), y0 + v * (y1 - y0), Math.max(0.5, rr), sub(['particles', 'liquid'], { c: 'ink', fill: 'solid', a: seg(draw, 0.8, 1) }));
      });
    }
    // Beam: a light ray crossing the cell at mid-liquid.
    if (p.beam) {
      const bA = typeof p.beam === 'number' ? clamp(p.beam, 0, 1) : 1;
      const by = (ys + bot - t) / 2;
      const lip0 = Math.max(12, t * 1.1);
      S.line(-X - lip0 - 0.2 * w, by, X + lip0 + 0.2 * w, by, sub('beam', { c: p.beamC || 'c3', w: 'hero', wobble: 0.2, a: bA * seg(draw, 0.7, 1) }));
    }
    S.path(surf, sub('meniscus', { c: 'ink', w: 'mark', wobble: 0.4, draw: seg(draw, 0.6, 1) }));
    // Glass walls: crayon glass band, hero outer edge, mark inner edge, lips at the top.
    S.poly([...outer, ...inner.slice().reverse()], sub('vessel', { w: 0, fill: 'crayon', wash: true, fc: 'mute', a: seg(draw, 0.3, 0.8), wobble: 0.4 }));
    S.path(outer, sub('vessel', { c: 'ink', w: 'hero', draw: seg(draw, 0, 0.6) }));
    S.path(inner, sub('vessel', { c: 'ink', w: 'mark', draw: seg(draw, 0.15, 0.7) }));
    const lip = Math.max(12, t * 1.1);
    S.line(-X - lip, top, -X + t, top, sub('vessel', { c: 'ink', w: 'hero', wobble: 0.3, a: seg(draw, 0.55, 0.75) }));
    S.line(X - t, top, X + lip, top, sub('vessel', { c: 'ink', w: 'hero', wobble: 0.3, a: seg(draw, 0.55, 0.75) }));
  });

  // ---------- wheel {angle, c, spokes, tyre, tread, sheen} ----------
  // Rubber tyre ring (crayon, dark-aware), mute sheen arc, rim, spokes, hub in c, and a marked spoke + valve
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
  define('wheel', {
    use: 'turning wheel (angle in degrees), marked spoke shows rotation',
    subKeys: ['rim', 'spokes', 'hub', 'marker'],
    params: ['angle', 'c', 'spokes', 'tyre', 'tread', 'sheen', 'fill'],
    defaults: { angle: 0, c: 'c4', spokes: 6, tyre: 'rubber' },
  }, function (S, p, size, sub) {
    const R = (size || 220) / 2;
    const ang = num(p.angle, 0);
    const nS = Math.max(3, Math.round(num(p.spokes, 6)));
    const c = p.c || 'c4';
    const { draw } = common(p);
    const ring = (r) => arcPts(r, 0, 360).slice(0, -1);
    const tyre = tyreToken(S, p.tyre || 'rubber');
    const tO = ring(0.96 * R), tI = ring(0.76 * R);
    S.poly([...tO, tO[0], tI[0], ...tI.reverse()], sub('rim', { w: 0, fill: p.fill || 'crayon', fc: tyre, a: seg(draw, 0.4, 0.8), wobble: 0.4 }));
    if (p.tread) {
      for (let k = 0; k < 40; k++) {
        const th = ang + (360 * k) / 40;
        const [t0x, t0y] = pol(0.90 * R, th);
        const [t1x, t1y] = pol(0.955 * R, th + 2);
        S.line(t0x, t0y, t1x, t1y, sub('rim', { c: 'mute', w: 3, wobble: 0, a: 0.55 * seg(draw, 0.5, 0.9) }));
      }
    }
    if (p.sheen !== false) S.path(arcPts(0.87 * R, 200, 290), sub.quiet('rim', { c: 'mute', w: 5, a: 0.7 * seg(draw, 0.5, 0.9), wobble: 0.2 }));
    S.circle(0, 0, 0.96 * R, sub('rim', { c: 'ink', w: 'hero', draw: seg(draw, 0, 0.5), overshoot: 8 }));
    S.circle(0, 0, 0.76 * R, sub('rim', { c: 'ink', w: 'mark', draw: seg(draw, 0.1, 0.6), overshoot: 0 }));
    S.circle(0, 0, 0.66 * R, sub('rim', { c: 'ink', w: 'mark', draw: seg(draw, 0.2, 0.7), overshoot: 0 }));
    for (let k = 0; k < nS; k++) {
      const th = ang + (360 * k) / nS;
      const [x0, y0] = pol(0.16 * R, th);
      const [x1, y1] = pol(0.66 * R, th);
      S.line(x0, y0, x1, y1, k === 0
        ? sub(['marker', 'spokes', 'spoke:0'], { c: 'c3', w: 'hero', wobble: 0.3, draw: seg(draw, 0.4, 0.9) })
        : sub(['spokes', 'spoke:' + k], { c: 'ink', w: 'mark', wobble: 0.3, draw: seg(draw, 0.4, 0.9) }));
    }
    S.circle(0, 0, 0.16 * R, sub('hub', { c: 'ink', fc: c, fill: 'crayon', w: 'mark', overshoot: 0, draw: seg(draw, 0.5, 0.9) }));
    const [vx, vy] = pol(0.86 * R, ang);
    S.circle(vx, vy, Math.max(6, 0.06 * R), sub('marker', { c: 'ink', fc: 'c3', fill: 'crayon', w: 3, overshoot: 0, a: seg(draw, 0.8, 1) }));
  });

  // ---------- ladder {levels:[{y, math}], at, c, w, size, rr} ----------
  // One rail, rungs (y in part coordinates: place the part at y = 0 to use stage y), math labels left of
  // the rungs, a crayon rider disc at `at` (a continuous level index). Old form: levels as numbers 0..1
  // (fractions of size, bottom to top). Sub-keys: rails, rungs (each also 'rung:i'), active (lit rung + rider).
  define('ladder', {
    use: 'energy-level ladder: rungs with labels and a rider at `at`',
    subKeys: ['rails', 'rungs', 'active'],
    params: ['levels', 'at', 'c', 'w', 'size', 'rr'],
    defaults: { at: 0, c: 'c1', rr: 18 },
  }, function (S, p, size, sub) {
    const s = size || 220;
    const raw = Array.isArray(p.levels) && p.levels.length ? p.levels : [0.15, 0.5, 0.85];
    const lv = Array.from(raw, (L, i) => {
      const fraction = raw.length > 1 ? i / (raw.length - 1) : 0.5;
      const fallback = s * 0.42 - fraction * s * 0.84;
      if (L != null && typeof L === 'object') return { ...L, y: num(L.y, fallback) };
      return { y: s * 0.42 - clamp(num(L, fraction), 0, 1) * s * 0.84 };
    });
    const at = clamp(num(p.at, 0), 0, lv.length - 1);
    const c = p.c || 'c1';
    const rw = Math.max(10, num(p.w, s * 0.72));
    const { draw } = common(p);
    const ys = lv.map((L) => L.y);
    S.line(0, Math.min(...ys) - 40, 0, Math.max(...ys) + 40, sub('rails', { c: 'mute', w: 'mark', draw: seg(draw, 0, 0.6) }));
    lv.forEach((L, i) => {
      const act = Math.abs(at - i) < 0.5;
      const keys = act ? ['active', 'rungs', 'rung:' + i] : ['rungs', 'rung:' + i];
      S.line(-rw / 2, L.y, rw / 2, L.y, sub(keys, { c: act ? c : 'ink', w: act ? 'hero' : 'mark', draw: seg(draw, 0.2 + 0.1 * i, 0.7 + 0.1 * i) }));
      if (L.math) {
        S.math(-rw / 2 - 26, L.y, L.math, sub(keys, { size: p.size || 56, anchor: 'end', c: act ? c : 'ink', a: seg(draw, 0.5, 1) }));
      }
    });
    const i0 = Math.min(lv.length - 2, Math.floor(at));
    const yr = lv.length > 1 ? S.mix(ys[Math.max(0, i0)], ys[Math.max(0, i0) + 1], at - Math.max(0, i0)) : ys[0];
    S.circle(0, yr, Math.max(2, num(p.rr, 18)), sub('active', { c: 'ink', fc: c, fill: 'crayon', w: 'mark', overshoot: 0, a: seg(draw, 0.6, 1) }));
  });

  // ================= new general props (Sprint 5) =================

  // ---------- rubberBand / spring {stretch, tension, style, coils, c, anchorC, showTension} ----------
  // Pull-back / restoring force. Two anchor blocks with pegs; peg A stays put, peg B moves right with
  // `stretch` (0..1). style 'band': a crayon rubber band looped round both pegs; `tension` (0..1) makes the
  // two strands straighter and thinner (a gentle sag at tension <= 0.2, taut straight lines at >= 0.7).
  // style 'spring': a clean 4B coil (strokes only, no fill) whose gaps open with stretch. showTension adds
  // outward pull arrows from both posts (away from the centre), longer as tension grows.
  define('rubberBand', {
    use: 'pull back / restoring force: band or spring between two pegs',
    aliases: ['spring'],
    subKeys: ['anchorA', 'anchorB', 'band', 'tension'],
    params: ['stretch', 'tension', 'style', 'coils', 'c', 'anchorC', 'showTension'],
    defaults: { stretch: 0.5, tension: 0.5, style: 'band', coils: 5, c: 'c3', anchorC: 'ink', showTension: true },
    aliasDefaults: { spring: { style: 'spring' } },
  }, function (S, p, size, sub, alias) {
    const s = size || 320;
    const stretch = clamp(num(p.stretch, 0.5), 0, 1);
    const tension = clamp(num(p.tension, 0.5), 0, 1);
    const isSpring = p.style === 'spring' || (p.style == null && alias === 'spring');
    const c = p.c || 'c3';
    const anchorC = p.anchorC || 'ink';
    const { draw } = common(p);
    const xA = -0.31 * s;
    const xB = xA + mix(0.36, 0.62, stretch) * s;
    const rp = 0.04 * s;                 // peg radius
    const bw = 0.08 * s, bh = 0.30 * s;  // anchor blocks
    // Anchor blocks (behind the band): crayon block on a short 4B foot.
    const anchor = (x, key, stage) => {
      S.rect(x - bw / 2, -bh / 2, bw, bh, sub(key, { r: 0.018 * s, c: 'ink', fc: anchorC, fill: 'crayon', w: 'mark', draw: seg(draw, stage, stage + 0.35) }));
      S.line(x - bw * 0.85, bh / 2, x + bw * 0.85, bh / 2, sub(key, { c: 'ink', w: 'mark', wobble: 0.3, draw: seg(draw, stage, stage + 0.3) }));
    };
    anchor(xA, 'anchorA', 0);
    anchor(xB, 'anchorB', 0.08);
    const peg = (x, key, stage) => {
      S.circle(x, 0, rp, sub.paper({ w: 0, fill: 'solid', fc: 'paper2', a: seg(draw, stage, stage + 0.2), overshoot: 0 }));
      S.circle(x, 0, rp, sub(key, { c: 'ink', w: 'mark', draw: seg(draw, stage, stage + 0.35), overshoot: 0 }));
    };
    peg(xA, 'anchorA', 0.05);
    peg(xB, 'anchorB', 0.12);
    const L = xB - xA;
    let reach = rp;                      // how far the band / coil sticks out past a peg centre
    if (!isSpring) {
      // One clean crayon stroke round both pegs. Thinner and straighter with tension.
      const bandW = Math.max(3, mix(0.042, 0.013, tension) * s);
      const slack = clamp((0.7 - tension) / 0.5, 0, 1);   // 1 at tension <= 0.2, 0 at tension >= 0.7
      const sag = slack * 0.06 * s;
      const rr = rp + bandW * 0.5 + 1;
      reach = rr + bandW * 0.5;
      const N = 32;
      const strand = (sgn) => {
        const out = [];
        for (let i = 0; i <= N; i++) {
          const u = i / N;
          out.push([xA + u * L, sgn * rr + sag * Math.sin(Math.PI * u)]);
        }
        return out;
      };
      const loop = [
        ...strand(-1).slice(0, -1),
        ...ellPts(rr, rr, -90, 90, xB, 0).slice(0, -1),
        ...strand(1).reverse().slice(0, -1),
        ...ellPts(rr, rr, 90, 270, xA, 0).slice(0, -1),
      ];
      S.path(loop, sub('band', { closed: true, c, w: bandW, wobble: 0.2, draw: seg(draw, 0.3, 0.9) }));
    } else {
      // Side view of a helix: a 4B front stroke per turn, a thinner back stroke between them.
      // Gaps between strokes = pitch / 2, so they open in proportion to the stretch.
      const coils = clamp(Math.round(num(p.coils, 5)), 2, 24);
      const lead = 0.035 * s;
      const x0 = xA + rp + lead, x1 = xB - rp - lead;
      const pitch = (x1 - x0) / coils;
      const ry = mix(0.085, 0.07, stretch) * s;
      const rx = 0.22 * pitch;
      reach = rp;
      const at = (th) => [x0 + (pitch * th) / (2 * Math.PI) + rx * Math.sin(th), -ry * Math.cos(th)];
      const leadSt = { c, w: 'mark', wobble: 0.2 };
      S.line(xA + rp, 0, x0, -ry, sub('band', { ...leadSt, draw: seg(draw, 0.3, 0.4) }));
      for (let k = 0; k < coils; k++) {
        const st = 0.35 + 0.5 * (k / coils);
        const half = (t0, t1) => {
          const out = [];
          for (let i = 0; i <= 12; i++) out.push(at(2 * Math.PI * k + t0 + ((t1 - t0) * i) / 12));
          return out;
        };
        S.path(half(0, Math.PI), sub('band', { c, w: 'guide', wobble: 0.2, a: 0.7, draw: seg(draw, st, st + 0.12) }));
        S.path(half(Math.PI, 2 * Math.PI), sub('band', { c, w: 'mark', wobble: 0.2, draw: seg(draw, st + 0.04, st + 0.16) }));
      }
      S.line(x1, -ry, xB - rp, 0, sub('band', { ...leadSt, draw: seg(draw, 0.85, 0.95) }));
    }
    // Pull arrows: outward from both posts (away from the centre), longer with tension.
    if (p.showTension !== false) {
      const len = (0.07 + 0.11 * tension) * s;
      const gap = Math.max(bw / 2, reach) + 0.035 * s;
      const aSt = (k) => sub(['tension', 'tension:' + k], { c, w: 'mark', wobble: 0.2, a: seg(draw, 0.8, 1) });
      S.arrow(xA - gap, 0, xA - gap - len, 0, aSt(0));
      S.arrow(xB + gap, 0, xB + gap + len, 0, aSt(1));
    }
  });

  // ---------- seesaw / balance {tilt, leftWeight, rightWeight, leftC, rightC, beamC, fulcrumC} ----------
  // Trade-off / weighted average. A crayon triangular-prism fulcrum, a 4B plank pivoting on it, and two
  // crayon weight blocks whose width and height follow leftWeight / rightWeight (0..1). tilt: -1..1 (x 18 deg, +1 =
  // right side down) or degrees when |tilt| > 1; when tilt is omitted it follows the weights.
  define('seesaw', {
    use: 'trade-off / balance: plank on a fulcrum with two weights',
    aliases: ['balance'],
    subKeys: ['fulcrum', 'beam', 'left', 'right'],
    params: ['tilt', 'leftWeight', 'rightWeight', 'leftC', 'rightC', 'beamC', 'fulcrumC'],
    defaults: { tilt: 0, leftWeight: 0.5, rightWeight: 0.5, leftC: 'c1', rightC: 'c3', beamC: 'ink', fulcrumC: 'c2' },
  }, function (S, p, size, sub) {
    const s = size || 340;
    const lW = clamp(num(p.leftWeight, 0.5), 0, 1);
    const rW = clamp(num(p.rightWeight, 0.5), 0, 1);
    const tRaw = p.tilt != null ? num(p.tilt, 0) : clamp((rW - lW) * 1.6, -1, 1);
    const deg = Math.abs(tRaw) > 1 ? clamp(tRaw, -30, 30) : tRaw * 18;
    const { draw } = common(p);
    const py = 0.07 * s;                 // pivot
    const baseY = 0.30 * s;
    const fw = 0.13 * s;
    const d = [0.05 * s, -0.035 * s];    // prism depth (back face offset)
    const apex = [0, py], bl = [-fw, baseY], br = [fw, baseY];
    const fc = p.fulcrumC || 'c2';
    // Ground line, then the prism: side face (darker wash) and front face (crayon).
    S.line(-0.32 * s, baseY, 0.34 * s, baseY, sub('fulcrum', { c: 'mute', w: 'mark', wobble: 0.3, draw: seg(draw, 0, 0.3) }));
    const side = [apex, [apex[0] + d[0], apex[1] + d[1]], [br[0] + d[0], br[1] + d[1]], br];
    S.poly(side, sub('fulcrum', { c: 'ink', w: 'mark', fc, fill: 'crayon', fa: 0.55, draw: seg(draw, 0.05, 0.4) }));
    S.poly([apex, br, bl], sub('fulcrum', { c: 'ink', w: 'hero', fc, fill: 'crayon', draw: seg(draw, 0, 0.4) }));
    // Plank + weights pivot together.
    const half = 0.44 * s, th = 0.036 * s;
    S.g({ x: 0, y: py, rot: deg }, () => {
      S.rect(-half, -th, 2 * half, th, sub('beam', { r: th * 0.3, c: p.beamC || 'ink', w: 'hero', fc: 'mute', fill: 'crayon', wash: true, draw: seg(draw, 0.2, 0.6) }));
      S.circle(0, -th * 0.5, th * 0.28, sub('beam', { c: p.beamC || 'ink', fc: p.beamC || 'ink', fill: 'solid', w: 'guide', overshoot: 0, a: seg(draw, 0.45, 0.6) }));
      const block = (sgn, wgt, col, key, stage) => {
        // Width and height both follow the weight: 0.8 vs 0.35 reads as clearly bigger / heavier.
        const bwid = mix(0.06, 0.22, wgt) * s, bht = mix(0.045, 0.19, wgt) * s;
        const cx = sgn * 0.31 * s;
        const y1 = -th;
        S.rect(cx - bwid / 2, y1 - bht, bwid, bht, sub(key, { r: bwid * 0.12, c: 'ink', fc: col, fill: 'crayon', w: 'mark', draw: seg(draw, stage, stage + 0.35) }));
        // Handle: a small 4B loop on top.
        S.arc(cx, y1 - bht, bwid * 0.2, 180, 360, sub(key, { c: 'ink', w: 'mark', wobble: 0.2, draw: seg(draw, stage + 0.2, stage + 0.45) }));
      };
      block(-1, lW, p.leftC || 'c1', 'left', 0.45);
      block(1, rW, p.rightC || 'c3', 'right', 0.5);
    });
  });

  // ---------- fence / gate {cutoff, open, posts, leftCount, rightCount, leftC, rightC, fenceC, gateC} ----------
  // Cutoff / decision threshold, seen front-on. A straight vertical dashed cutoff line runs through the hinge
  // post at horizontal fraction `cutoff`. Left of the hinge: a fence section of `posts` upright pickets on two
  // rails. Right of the hinge: the gate panel; `open` (0..1) swings it towards the viewer by up to 70 deg, so
  // its width shrinks by cos(open * 70 deg) (no shear) and a dotted swing arc on the ground shows how far.
  // The gate pickets are gateC (default c1) so the swinging panel reads apart from the fixed fence (fenceC).
  // Left / right crayon tokens sit in their own zones beside the fence and gate, never overlapping them.
  define('fence', {
    use: 'cutoff / threshold: picket fence with a gate between two groups',
    aliases: ['gate'],
    subKeys: ['boundary', 'gate', 'left', 'right'],
    params: ['cutoff', 'open', 'posts', 'leftCount', 'rightCount', 'leftC', 'rightC', 'fenceC', 'gateC'],
    defaults: { cutoff: 0.5, open: 0, posts: 3, leftCount: 4, rightCount: 4, leftC: 'c1', rightC: 'c3', fenceC: 'c2', gateC: 'c1' },
  }, function (S, p, size, sub) {
    const s = size || 360;
    const cutoff = clamp(num(p.cutoff, 0.5), 0.15, 0.85);
    const open = clamp(num(p.open, 0), 0, 1);
    const posts = clamp(Math.round(num(p.posts, 3)), 1, 64);
    const nL = clamp(Math.round(num(p.leftCount, 4)), 0, 200);
    const nR = clamp(Math.round(num(p.rightCount, 4)), 0, 200);
    const fcol = p.fenceC || 'c2';
    const { draw } = common(p);
    const half = 0.48 * s;
    const gy = 0.24 * s;                  // ground line
    const ph = 0.3 * s;                   // picket height
    const FW = 0.24 * s;                  // fence section width (left of the hinge)
    const GW = 0.21 * s;                  // closed gate width (right of the hinge)
    const pad = 0.035 * s, zoneMin = 0.1 * s;
    // Hinge / cutoff x: follows cutoff, clamped so both token zones keep at least zoneMin.
    const lo = -half + zoneMin + pad + FW, hi = half - zoneMin - pad - GW;
    const xh = mix(lo, hi, (cutoff - 0.15) / 0.7);
    // Ground line, then the vertical dashed cutoff through the hinge post.
    S.line(-half, gy, half, gy, sub('boundary', { c: 'mute', w: 'mark', wobble: 0.2, draw: seg(draw, 0, 0.3) }));
    S.line(xh, -0.4 * s, xh, gy + 0.09 * s, sub('boundary', { c: 'mute', w: 'mark', dash: [12, 9], wobble: 0, draw: seg(draw, 0.05, 0.4) }));
    // Tokens: a tidy jittered grid inside each zone (jitter small enough that tokens never touch).
    const cluster = (n, x0, x1, col, key, salt, stage) => {
      if (n <= 0) return;
      const y0 = -0.36 * s, y1 = gy - 0.04 * s;
      const wR = x1 - x0, hR = y1 - y0;
      const cols = clamp(Math.round(Math.sqrt((n * wR) / hR)), 1, n);
      const rows = Math.ceil(n / cols);
      const cw = wR / cols, chh = hR / rows;
      const tr = Math.min(0.032 * s, 0.36 * Math.min(cw, chh));
      for (let i = 0; i < n; i++) {
        const ci = i % cols, ri = Math.floor(i / cols);
        const jx = (jit(i, salt) - 0.5) * 0.16, jy = (jit(i, salt + 3) - 0.5) * 0.16;
        const cx = x0 + (ci + 0.5 + jx) * cw;
        const cy = y0 + (ri + 0.5 + jy) * chh;
        const st = stage + 0.25 * (i / Math.max(1, n));
        const pop = seg(draw, st, st + 0.3);
        if (pop <= 0.002) continue;
        S.circle(cx, cy, tr * mix(0.6, 1, S.tw(pop, 0, 1, 'out')), sub([key, key + ':' + i], { c: 'ink', fc: col, fill: 'crayon', w: 'mark', overshoot: 0, a: pop }));
      }
    };
    cluster(nL, -half, xh - FW - pad, p.leftC || 'c1', 'left', 11, 0.4);
    cluster(nR, xh + GW + pad, half, p.rightC || 'c3', 'right', 29, 0.45);
    // One upright picket with a pointed top (front-on: never sheared).
    const picket = (x, w, key, st, col) => {
      S.poly([[x - w / 2, gy], [x + w / 2, gy], [x + w / 2, gy - ph], [x, gy - ph - w * 0.6], [x - w / 2, gy - ph]],
        sub(key, { c: 'ink', w: 'guide', fc: col || fcol, fill: 'crayon', sharp: true, draw: st }));
    };
    const rails = [0.3, 0.7];
    // Fence section: `posts` non-overlapping pickets; staging is normalised over 0..1 whatever the count.
    const pitchF = FW / posts;
    const pwF = Math.min(0.055 * s, pitchF * 0.6);
    for (const fr of rails) {
      S.line(xh - FW, gy - ph * fr, xh, gy - ph * fr, sub('boundary', { c: 'ink', w: 'guide', wobble: 0.2, draw: seg(draw, 0.15, 0.45) }));
    }
    for (let k = 0; k < posts; k++) {
      const st = 0.1 + 0.4 * (k / Math.max(1, posts - 1));
      picket(xh - FW + (k + 0.5) * pitchF, pwF, 'boundary', seg(draw, st, st + 0.3));
    }
    // Hinge post: a taller crayon post centred on the cutoff line.
    const hpw = 0.03 * s;
    S.rect(xh - hpw / 2, gy - ph - 0.04 * s, hpw, ph + 0.04 * s, sub('boundary', { r: hpw * 0.3, c: 'ink', w: 'mark', fc: fcol, fill: 'crayon', draw: seg(draw, 0.1, 0.4) }));
    // Gate panel: width GW * cos(open * 70 deg), two pickets on two rails, plus the dotted swing arc.
    const phi = open * 70 * DEG;
    const gw = GW * Math.cos(phi);
    const gSt = seg(draw, 0.5, 0.85);
    const gx0 = xh + hpw / 2;
    for (const fr of [0.18, 0.82]) {      // gate rails sit apart from the fence rails: a separate panel
      S.line(gx0, gy - ph * 0.96 * fr, gx0 + gw, gy - ph * 0.96 * fr, sub('gate', { c: 'ink', w: 'guide', wobble: 0.2, draw: gSt }));
    }
    const gpw = Math.min(0.055 * s, (GW / 2) * 0.6) * mix(0.35, 1, Math.cos(phi));
    for (const u of [0.3, 0.8]) picket(gx0 + gw * u, gpw, 'gate', gSt, p.gateC || 'c1');
    if (open > 0.01) {
      const k = 0.6;                    // the ground plane seen from slightly above
      const arc = [];
      const nA = Math.max(6, Math.ceil(open * 14));
      for (let i = 0; i <= nA; i++) {
        const a = (phi * i) / nA;
        arc.push([gx0 + GW * Math.cos(a), gy + k * GW * Math.sin(a)]);
      }
      S.path(arc, sub('gate', { c: 'ink', w: 'mark', dash: [3, 8], wobble: 0, draw: seg(draw, 0.7, 0.95) }));
      const end = arc[arc.length - 1];
      S.circle(end[0], end[1], Math.max(4, 0.016 * s), sub('gate', { c: 'ink', fc: p.gateC || 'c1', fill: 'crayon', w: 'guide', overshoot: 0, a: seg(draw, 0.85, 1) }));
    }
    S.circle(xh, gy - ph * 0.5, Math.max(4, 0.012 * s), sub('gate', { c: 'ink', fc: 'ink', fill: 'solid', w: 'guide', overshoot: 0, a: seg(draw, 0.7, 1) }));
  });

  // ---------- jar {level, segments, ticks, c, glassC} ----------
  // Share / capacity / accumulation. A rounded glass jar (crisp 4B outline, nothing filled above the liquid so
  // the empty glass shows the page through it), a highlight stroke, lip rim, measurement ticks on the left
  // wall, crayon liquid rising to `level` (0..1) under a gently curved meniscus; or stacked crayon bands from
  // `segments: [{ frac, c, key }]` (fractions of the jar, bottom first). segments: [] is an empty jar.
  define('jar', {
    use: 'share / capacity: glass jar filled to a level, or stacked shares',
    subKeys: ['vessel', 'rim', 'ticks', 'liquid', 'meniscus'],
    params: ['level', 'segments', 'ticks', 'c', 'glassC'],
    defaults: { level: 0.6, segments: null, ticks: 4, c: 'c1', glassC: 'ink' },
  }, function (S, p, size, sub) {
    const s = size || 300;
    const c = p.c || 'c1';
    const gc = p.glassC || 'ink';
    const { draw } = common(p);
    const bwH = 0.27 * s;                // body half width
    const nwH = 0.19 * s;                // neck half width
    const yBot = 0.42 * s, yShB = -0.20 * s, yShT = -0.29 * s, yNeck = -0.34 * s;
    const rb = 0.07 * s;
    const sh = (sgn) => {               // shoulder curve from body wall to neck (one side), top to bottom
      const out = [];
      for (let i = 0; i <= 10; i++) {
        const u = i / 10;
        const e = 0.5 - 0.5 * Math.cos(Math.PI * u);
        out.push([sgn * mix(nwH, bwH, e), mix(yShT, yShB, u)]);
      }
      return out;
    };
    const outline = [
      [-nwH, yNeck], ...sh(-1), [-bwH, yBot - rb], ...arcPts(rb, 180, 90, -bwH + rb, yBot - rb),
      [bwH - rb, yBot], ...arcPts(rb, 90, 0, bwH - rb, yBot - rb), [bwH, yShB], ...sh(1).reverse(), [nwH, yNeck],
    ];
    // Liquid: inside the straight body (inset from the glass).
    const ins = 0.022 * s;
    const X = bwH - ins, bot = yBot - ins, topMax = yShB + 0.01 * s;
    const H = bot - topMax;
    const segs = Array.isArray(p.segments) ? p.segments : null;
    const level = segs ? clamp(segs.reduce((acc, q) => acc + Math.max(0, num(q && q.frac, 0)), 0), 0, 1) : clamp(num(p.level, 0.6), 0, 1);
    const yL = bot - level * H;
    const men = Math.min(0.02 * s, (bot - yL) * 0.5);
    const surf = [];
    for (let i = 0; i <= 24; i++) {
      const u = i / 24;
      // Concave meniscus: the liquid climbs the glass a little at both walls.
      surf.push([-X + u * 2 * X, yL - men + men * Math.sin(Math.PI * u)]);
    }
    const aL = seg(draw, 0.45, 0.85);
    if (level > 0.004) {
      if (!segs) {
        S.poly([...surf, ...uPath(X, yL, bot, rb - ins).reverse()], sub('liquid', { w: 0, fill: 'crayon', fc: c, a: aL, wobble: 0.3 }));
      } else {
        let acc = 0;
        segs.forEach((q, i) => {
          const f = Math.max(0, num(q && q.frac, 0));
          if (f <= 0.0005 || acc >= 1) return;
          const y0 = bot - acc * H;
          acc = Math.min(1, acc + f);
          const y1 = bot - acc * H;
          const last = acc >= level - 1e-9;
          const keys = [q.key ? String(q.key) : 'seg:' + i, 'seg:' + i, 'liquid'];
          const topEdge = last ? surf.map(([x, y]) => [x, y - (yL - y1)]) : [[-X, y1], [X, y1]];
          const pts = i === 0 || acc - f <= 1e-9
            ? [...topEdge, ...uPath(X, y1, y0, rb - ins).reverse().slice(1, -1)]
            : [...topEdge, [X, y0], [-X, y0]];
          S.poly(pts, sub(keys, { w: 0, fill: 'crayon', fc: q.c || ['c1', 'c3', 'c2', 'c4'][i % 4], a: aL, wobble: 0.3 }));
          if (!last) S.line(-X, y1, X, y1, sub(keys, { c: 'ink', w: 'guide', wobble: 0.2, a: aL }));
        });
      }
      S.path(surf, sub('meniscus', { c: 'ink', w: 'mark', wobble: 0.3, draw: seg(draw, 0.6, 0.95) }));
    }
    // Measurement ticks on the left wall.
    const nTk = clamp(Math.round(num(p.ticks, 4)), 0, 40);
    for (let k = 1; k <= nTk; k++) {
      const y = bot - (k / (nTk + 1)) * H;
      const len = (k % 2 === 0 ? 0.07 : 0.045) * s;
      S.line(-bwH + 0.005 * s, y, -bwH + len, y, sub(['ticks', 'tick:' + k], { c: gc, w: 'guide', wobble: 0.2, a: seg(draw, 0.55, 0.9) }));
    }
    // Glass outline (no fill), a highlight stroke on the right wall, then the rim (lip band) on top.
    S.path(outline, sub('vessel', { closed: true, c: gc, w: 'hero', wobble: 0.3, draw: seg(draw, 0, 0.6) }));
    S.line(bwH - 0.07 * s, yShB + 0.06 * s, bwH - 0.07 * s, yShB + 0.24 * s, sub.quiet('vessel', { c: 'mute', w: 'mark', wobble: 0.2, a: seg(draw, 0.6, 0.9) }));
    const lipW = nwH * 2 + 0.05 * s, lipH = 0.065 * s;
    S.rect(-lipW / 2, yNeck - lipH, lipW, lipH, sub('rim', { r: lipH * 0.35, c: gc, w: 'mark', fc: 'mute', fill: 'crayon', wash: true, draw: seg(draw, 0.3, 0.7) }));
  });

  // ---------- tokenCards {items, weights, active, c, colors} ----------
  // Discrete choices / ranked candidates. Rows of 4B index cards; each has a coloured header rule, a bare
  // ink label (nothing behind it, at least 12% inner padding each side) and a crayon weight bar at the
  // bottom whose width is weights[i] (0..1). The `active` card is lifted; its border, header and bar carry
  // the accent colour while its word stays ink. The whole block stays within maxWidth (default
  // min(size * 3.2, 1600)); more cards wrap onto further rows. items: [] draws nothing.
  // Keys per card: card:i, bar:i, label:i (all three also answer item:i, their bare families card / bar /
  // label / item, and 'active' on the active card); every piece of card i shares the focus group item:i.
  // Allow extra width for wide glyphs, including in the fallback font, with tracking.
  const labelCharWidth = (ch) => 'MW@%'.includes(ch) ? 0.9 : 0.7;
  const LABEL_PAD = 0.12;                // inner padding per side, fraction of the card width
  define('tokenCards', {
    use: 'discrete choices: row of index cards with weight bars',
    subKeys: ['card:i', 'bar:i', 'label:i', 'item:i', 'active'],
    params: ['items', 'weights', 'active', 'c', 'colors', 'maxWidth'],
    defaults: { items: ['A', 'B', 'C'], weights: [0.6, 0.25, 0.15], active: -1, c: 'c1', colors: ['c1', 'c3', 'c2', 'c4'] },
  }, function (S, p, size, sub) {
    const s = size || 360;
    const items = Array.from(Array.isArray(p.items) ? p.items : ['A', 'B', 'C'], (it) => String(it ?? ''));
    const n = items.length;
    if (!n) return;
    const weights = Array.isArray(p.weights) ? p.weights : [0.6, 0.25, 0.15];
    const colors = Array.isArray(p.colors) && p.colors.length ? p.colors : ['c1', 'c3', 'c2', 'c4'];
    const active = Math.round(num(p.active, -1));
    const { draw } = common(p);
    const FLOOR = 34, MAXF = 72;
    const maxW = num(p.maxWidth, Math.max(120, Math.min(s * 3.2, 1600)));
    if (maxW <= 0) return;
    const gap = 0.045 * s;
    // Card width: the comfortable size, widened so the longest label fits at the 34 px floor with 12% padding,
    // but never wider than the whole block.
    const widths = items.map((it) => Array.from(it).reduce((w, ch) => w + labelCharWidth(ch), 0));
    const widest = widths.reduce((m, w) => Math.max(m, w), 0.7);
    const need = (widest * FLOOR) / (1 - 2 * LABEL_PAD);
    const cw = Math.min(maxW, Math.max(0.3 * s, need));
    const perRow = clamp(Math.floor((maxW + gap) / (cw + gap)), 1, n);
    const rows = Math.ceil(n / perRow);
    const ch = Math.min(0.62 * s, cw * 1.32);
    const gapY = 0.08 * s;
    const lift0 = 0.07 * ch;
    const totalH = rows * ch + (rows - 1) * gapY;
    for (let i = 0; i < n; i++) {
      const isAct = i === active;
      const col = isAct && p.c ? p.c : colors[i % colors.length];
      const r = Math.floor(i / perRow), inRow = Math.min(perRow, n - r * perRow);
      const rowW = inRow * cw + (inRow - 1) * gap;
      const x = -rowW / 2 + (i - r * perRow) * (cw + gap);
      const y = -totalH / 2 + r * (ch + gapY) + (isAct ? -lift0 : 0);
      const st = 0.12 * (i / Math.max(1, n - 1));
      const keys = (piece) => (isAct ? [piece + ':' + i, 'item:' + i, 'active'] : [piece + ':' + i, 'item:' + i]);
      const grp = 'item:' + i;
      S.rect(x, y, cw, ch, sub(keys('card'), { grp, r: Math.min(cw, ch) * 0.06, c: isAct ? col : 'ink', w: isAct ? 'hero' : 'mark', wobble: 0.3, draw: seg(draw, st, st + 0.45) }));
      S.line(x + cw * LABEL_PAD, y + ch * 0.2, x + cw * (1 - LABEL_PAD), y + ch * 0.2, sub(keys('card'), { grp, c: col, w: isAct ? 'mark' : 'guide', wobble: 0.2, draw: seg(draw, st + 0.2, st + 0.55) }));
      // Weight bar: 4B track + crayon fill, bottom of the card.
      const bx = x + cw * LABEL_PAD, bwid = cw * (1 - 2 * LABEL_PAD), bhh = Math.max(10, ch * 0.08), by = y + ch * 0.8;
      const wv = clamp(num(weights[i], 0), 0, 1);
      S.rect(bx, by, bwid, bhh, sub(keys('bar'), { grp, r: bhh * 0.3, c: isAct ? col : 'mute', w: 'guide', wobble: 0.2, draw: seg(draw, st + 0.3, st + 0.6) }));
      if (wv > 0.004) {
        S.rect(bx, by, clamp(bwid * wv, Math.min(bhh * 0.6, bwid), bwid), bhh, sub(keys('bar'), { grp, r: bhh * 0.3, c: 'ink', w: 'guide', fc: col, fill: 'crayon', a: seg(draw, st + 0.45, st + 0.8) }));
      }
      // Label: bare ink text between the header rule and the bar, at least 12% padding each side.
      const room = cw * (1 - 2 * LABEL_PAD);
      let str = items[i];
      const fit = room / Math.max(1, widths[i]);
      const fs = clamp(Math.min(cw * 0.36, ch * 0.3, fit), FLOOR, MAXF);
      if (widths[i] * fs > room + 1e-6) {
        let used = labelCharWidth('…') * fs;
        str = '';
        if (used <= room) {
          for (const ch of items[i]) {
            used += labelCharWidth(ch) * fs;
            if (used > room) break;
            str += ch;
          }
          str += '…';
        }
      }
      S.label(x + cw / 2, y + ch * 0.5, str, sub(keys('label'), { grp, size: fs, c: 'ink', duotone: false, preserveCase: true, a: seg(draw, st + 0.4, st + 0.75) }));
    }
  });

  // ---------- peopleGrid {total, cols, highlighted, highlightC, baseC, groups} ----------
  // Cohort / base rate. A grid of small person icons (head + shoulders), row-major from the top left. The
  // first `highlighted` people are solid crayon in highlightC (key 'highlighted'); everyone else is a clean
  // outline only in baseC (default mute, key 'rest'), so the highlighted few pop on Rose and Night alike.
  // Or `groups: [{ count, c, key }]` fills consecutive runs (keys 'group:<key>'; the remainder is 'rest').
  // Every icon also answers person:i. total: 0 draws nothing.
  define('peopleGrid', {
    use: 'cohort / base rate: grid of person icons, some highlighted',
    subKeys: ['highlighted', 'rest', 'group:<key>', 'person:i'],
    params: ['total', 'cols', 'highlighted', 'highlightC', 'baseC', 'groups'],
    defaults: { total: 20, cols: 5, highlighted: 4, highlightC: 'c3', baseC: 'mute', groups: null },
  }, function (S, p, size, sub) {
    const s = size || 360;
    const total = clamp(Math.round(num(p.total, 20)), 0, 2000);
    if (!total) return;
    const cols = clamp(Math.round(num(p.cols, 5)), 1, total);
    const rows = Math.ceil(total / cols);
    const { draw } = common(p);
    const cell = Math.min(s / cols, s / rows);
    const gx0 = -(cols * cell) / 2, gy0 = -(rows * cell) / 2;
    const groups = Array.isArray(p.groups) && p.groups.length ? p.groups : null;
    const baseC = p.baseC || 'mute';
    const who = (i) => {
      if (groups) {
        let acc = 0;
        for (let g = 0; g < groups.length; g++) {
          const q = groups[g] || {};
          acc += Math.max(0, Math.round(num(q.count, 0)));
          if (i < acc) return { c: q.c || ['c3', 'c1', 'c2', 'c4'][g % 4], key: 'group:' + (q.key != null ? q.key : g), on: true };
        }
        return { c: baseC, key: 'rest', on: false };
      }
      const nh = Math.max(0, Math.round(num(p.highlighted, 4)));
      return i < nh ? { c: p.highlightC || 'c3', key: 'highlighted', on: true } : { c: baseC, key: 'rest', on: false };
    };
    const hr = cell * 0.15;
    for (let i = 0; i < total; i++) {
      const ci = i % cols, ri = Math.floor(i / cols);
      const cx = gx0 + (ci + 0.5) * cell, cy = gy0 + (ri + 0.5) * cell;
      const w = who(i);
      const keys = [w.key, 'person:' + i];
      const st = 0.7 * (i / total);
      const dd = seg(draw, st, st + 0.3);
      if (dd <= 0.002) continue;
      // Shoulders: an upper half-ellipse with a flat base. Icons pop in whole (alpha + a small grow).
      const by = cy + cell * 0.36;
      const k = mix(0.6, 1, S.tw(dd, 0, 1, 'out'));
      const body = ellPts(cell * 0.27 * k, cell * 0.33 * k, 180, 360, cx, by);
      const look = w.on
        ? { c: 'ink', w: 'mark', fc: w.c, fill: 'crayon', a: dd }
        : { c: w.c, w: 'mark', a: dd };
      S.poly(body, sub(keys, { ...look, wobble: 0.3 }));
      S.circle(cx, by - (by - (cy - cell * 0.17)) * k, hr * k, sub(keys, { ...look, overshoot: 0 }));
    }
  });

  Ink.partsMeta = Object.freeze({ ...(Ink.partsMeta && typeof Ink.partsMeta === 'object' ? Ink.partsMeta : {}), ...META });
  Ink.partsCommonParams = COMMON_PARAMS;
})(typeof window !== 'undefined' ? window : globalThis);
