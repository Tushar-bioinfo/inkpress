// W5-P2A Stage 1 prototype layer (NOT engine code). Builds on the W5-P1 snapshot (proto.w5p1.js, window.W5):
//  1. Night palette candidates (CURRENT, P1..P4) registered IN MEMORY under their own ids (night-p1 ...), so each
//     tile's palette object, KaTeX cache key and texture cache key stay separate. tokens.json is never touched.
//  2. The two locked per-row hybrids (Rose Hybrid, Night Hybrid) composed from the W5-P1 options by element class.
//  3. Composite scenes for sheet A1 (trio + hero, blocks, plot/bar + whole/bar, rocLinked + attentionMap).
// No CSS filter, no SVG filter element, no unseeded randomness (all grain comes from the seeded Ink.riso.rng).
(function (global) {
  'use strict';
  const W5 = global.W5;
  const R = Ink.riso;
  const mix = R.mixHex, CREAM = R.CREAM;
  const P = (global.P2 = { errors: W5.errors });

  // ------------------------------------------------------------------ palettes
  const NIGHT0 = Ink.palette('night');
  const KEEP = { paper: '#15122B', paper2: '#1F1A3D', ink: '#F5EAD3', mute: '#9D94BC' };
  const CAND = {
    CUR: { name: 'CURRENT', sub: 'teal → pink → yellow → lavender', c1: '#45D9C8', c2: '#FF5C9A', c3: '#FFD23F', c4: '#A58BFF' },
    P1: { name: 'P1 · Cyan → Pink → Yellow', sub: 'direct reorder', c3: '#3EE8DC', c1: '#FF5C9A', c2: '#FFD23F', c4: '#A58BFF' },
    P2: { name: 'P2 · Ice-Cyan → Coral → Amber', sub: 'warm amber-gold c2, iris c4', c3: '#3CF0E6', c1: '#FF66A3', c2: '#FFBE4F', c4: '#9B8BFF' },
    P3: { name: 'P3 · Sky-Cyan → Pink → Tangerine', sub: 'showme alt 1: coral-orange c2', c3: '#32E6F2', c1: '#FF5C9A', c2: '#FF9B54', c4: '#A58BFF' },
    P4: { name: 'P4 · Mint → Orchid → Butter', sub: 'showme alt 2: periwinkle c4', c3: '#42EAD8', c1: '#F768A8', c2: '#E8D95A', c4: '#7FA6FF' },
  };
  P.CAND = CAND;
  P.palId = {};
  Object.entries(CAND).forEach(([k, c]) => {
    if (k === 'CUR') {   // CURRENT must equal the shipped night palette exactly
      ['c1', 'c2', 'c3', 'c4'].forEach((t) => { if (NIGHT0[t].toUpperCase() !== c[t]) P.errors.push(`CURRENT ${t} ${NIGHT0[t]} != ${c[t]}`); });
      Object.entries(KEEP).forEach(([t, v]) => { if (NIGHT0[t].toUpperCase() !== v) P.errors.push(`night ${t} ${NIGHT0[t]} != ${v}`); });
      P.palId[k] = 'night';
      return;
    }
    const id = 'night-' + k.toLowerCase();
    const obj = Object.assign({}, NIGHT0, KEEP, { id, c1: c.c1, c2: c.c2, c3: c.c3, c4: c.c4, cat1: c.c3, cat2: c.c1, cat3: c.c2, cat4: c.c4 });
    Ink.palette(obj);                       // Ink._palettes[id]
    Ink.tokens.palettes[id] = obj;          // forms that read Ink.tokens.palettes[fig.ctx.pal]
    P.palId[k] = id;
  });
  // cat1..4 order the user asked for: cyan, pink, yellow/amber/tangerine/butter, lavender/iris/periwinkle.
  P.catOf = (k) => (k === 'CUR' ? ['#45D9C8', '#FF5C9A', '#FFD23F', '#A58BFF'] : [CAND[k].c3, CAND[k].c1, CAND[k].c2, CAND[k].c4]);
  // In-memory swap of the 'night' name itself around each mount (anything that looks night up by name).
  P.withNight = (k, fn) => {
    const o = Ink.palette(P.palId[k]), t0 = Ink.tokens.palettes.night, p0 = Ink._palettes.night;
    Ink.tokens.palettes.night = o; Ink._palettes.night = o;
    try { return fn(); } finally { Ink.tokens.palettes.night = t0; Ink._palettes.night = p0; }
  };

  // ------------------------------------------------------------------ A3: the attached 8-swatch image palette
  // Swatches sampled from the screenshot (left → right): #E4C8C1 #DB7990 #CD526E #A83E59 #AB2F4B #AC2344 #3A0F79 #380065.
  // (Screenshot colours may be shifted by colour management; the tooltip there read "#E48FA…".)
  // 'AA' columns keep each swatch's hue + saturation and move only HSL lightness until ≥ 4.6 : 1 on paper AND paper2.
  P.IMG = ['#E4C8C1', '#DB7990', '#CD526E', '#A83E59', '#AB2F4B', '#AC2344', '#3A0F79', '#380065'];
  const ROSE0 = Ink.palette('rose');
  const A3 = {
    NCUR: { base: 'night', name: 'CURRENT NIGHT', sub: 'shipped night · Night Hybrid glow', glow: 'night' },
    DRAW: { base: 'night', name: 'IMAGE · DARK, as-is', sub: 'image hexes untouched · Night Hybrid', glow: 'night',
      over: { paper: '#380065', paper2: '#3A0F79', ink: '#E4C8C1', mute: '#A994B8', c3: '#DB7990', c1: '#CD526E', c2: '#AC2344', c4: '#A83E59' },
      note: 'paper #380065 · paper2 #3A0F79 · ink #E4C8C1 (image) · mute #A994B8 (derived)' },
    DAA: { base: 'night', name: 'IMAGE · DARK, AA-lifted', sub: 'same hues, lightness raised to pass · Night Hybrid', glow: 'night',
      over: { paper: '#380065', paper2: '#3A0F79', ink: '#E4C8C1', mute: '#A994B8', c3: '#EAB1BF', c1: '#E3748E', c2: '#AE81EF', c4: '#D07F93' },
      note: 'c3 ← #DB7990 · c1 ← #AC2344 · c2 ← #3A0F79 · c4 ← #A83E59' },
    RCUR: { base: 'rose', name: 'CURRENT ROSE', sub: 'shipped rose · Rose Hybrid glow', glow: 'rose' },
    LAA: { base: 'rose', name: 'IMAGE · LIGHT, AA', sub: 'rose 2-ink structure · Rose Hybrid', glow: 'rose',
      over: { ink: '#380065', c3: '#AC2344', c1: '#B13350', c2: '#631ACF', c4: '#3A0F79' },
      note: 'paper / paper2 / mute = rose · ink #380065 · c1 ← #CD526E · c2 ← #3A0F79 (lifted)' },
  };
  Object.entries(A3).forEach(([k, a]) => {
    const base = a.base === 'rose' ? ROSE0 : NIGHT0;
    if (!a.over) { a.id = a.base; return; }
    const o = a.over;
    a.id = 'img-' + k.toLowerCase();
    const obj = Object.assign({}, base, o, { id: a.id, cat1: o.c3, cat2: o.c1, cat3: o.c2, cat4: o.c4 });
    Ink.palette(obj); Ink.tokens.palettes[a.id] = obj;
  });
  P.A3 = A3;

  // ------------------------------------------------------------------ A4: image swatches in seeded random orders
  // Shipped night paper / paper2 / ink / mute kept. The 6 visible swatches (the two near-black purples #3A0F79 /
  // #380065 score 1.2–1.3 : 1 on night paper, i.e. invisible) are shuffled with Ink.riso.rng (seeded, not
  // Math-random); the first 4 fill c3 (answer), c1 (subject), c2 (opposer), c4 (control). Each column gets a new c3.
  const POOL = ['#E4C8C1', '#DB7990', '#CD526E', '#A83E59', '#AB2F4B', '#AC2344'];
  const A4 = [{ key: 'CUR', id: 'night', name: 'CURRENT NIGHT', seed: null, c3: NIGHT0.c3, c1: NIGHT0.c1, c2: NIGHT0.c2, c4: NIGHT0.c4 }];
  const usedC3 = new Set();
  for (let seed = 401, n = 1; n <= 4 && seed < 600; seed++) {
    const rnd = R.rng(seed), a = POOL.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    if (usedC3.has(a[0])) continue;
    usedC3.add(a[0]);
    const id = 'img-r' + n, o = { c3: a[0], c1: a[1], c2: a[2], c4: a[3] };
    const obj = Object.assign({}, NIGHT0, KEEP, o, { id, cat1: o.c3, cat2: o.c1, cat3: o.c2, cat4: o.c4 });
    Ink.palette(obj); Ink.tokens.palettes[id] = obj;
    A4.push(Object.assign({ key: 'R' + n, id, name: 'R' + n + ' · seed ' + seed, seed }, o));
    n++;
  }
  P.A4 = A4;

  // ------------------------------------------------------------------ A5: coolors 7209b7-4361ee-4cc9f0-f72585-3a0ca3
  // Night paper / paper2 / ink / mute kept. 3 seeded random orders of the 5 hexes as-is (first 4 → c3, c1, c2, c4),
  // then one AA column: same hue + saturation, HSL lightness raised until ≥ 4.6 : 1 on paper AND paper2,
  // ordered cyan answer → pink subject → blue opposer → violet control.
  P.POOL5 = ['#7209B7', '#4361EE', '#4CC9F0', '#F72585', '#3A0CA3'];
  const A5 = [{ key: 'CUR', id: 'night', name: 'CURRENT NIGHT', seed: null, c3: NIGHT0.c3, c1: NIGHT0.c1, c2: NIGHT0.c2, c4: NIGHT0.c4 }];
  const reg5 = (key, id, name, seed, o, note) => {
    const obj = Object.assign({}, NIGHT0, KEEP, o, { id, cat1: o.c3, cat2: o.c1, cat3: o.c2, cat4: o.c4 });
    Ink.palette(obj); Ink.tokens.palettes[id] = obj;
    A5.push(Object.assign({ key, id, name, seed, note }, o));
  };
  const used5 = new Set();
  for (let seed = 501, n = 1; n <= 3 && seed < 700; seed++) {
    const rnd = R.rng(seed), a = P.POOL5.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    if (used5.has(a[0])) continue;
    used5.add(a[0]);
    reg5('R' + n, 'cool-r' + n, 'R' + n + ' · seed ' + seed, seed, { c3: a[0], c1: a[1], c2: a[2], c4: a[3] }, 'left out: ' + a[4]);
    n++;
  }
  reg5('AA', 'cool-aa', 'AA · cyan → pink → blue → violet', null, { c3: '#4CC9F0', c1: '#F8348D', c2: '#6880F1', c4: '#B95AF7' },
    'c1 ← #F72585 · c2 ← #4361EE · c4 ← #7209B7 (lightness only)');
  P.A5 = A5;
  // A6: the user's pick R1 (seed 501) as-is vs the same order with lightness-lifted hexes (≥ 4.6 : 1).
  reg5('R1AA', 'cool-r1aa', 'R1 order · AA-lifted', null, { c3: '#F8348D', c1: '#6880F1', c2: '#4CC9F0', c4: '#B95AF7' },
    'c3 ← #F72585 · c1 ← #4361EE · c4 ← #7209B7 (lightness only)');
  P.A6 = [A5[0], A5.find((a) => a.key === 'R1'), A5.find((a) => a.key === 'R1AA')];
  // In-memory swap of a base name ('night' / 'rose') to another palette object around one mount.
  P.withPal = (baseName, id, fn) => {
    const o = Ink.palette(id), t0 = Ink.tokens.palettes[baseName], p0 = Ink._palettes[baseName];
    Ink.tokens.palettes[baseName] = o; Ink._palettes[baseName] = o;
    try { return fn(); } finally { Ink.tokens.palettes[baseName] = t0; Ink._palettes[baseName] = p0; }
  };

  // WCAG 2.x contrast
  const lum = (hex) => R.hex2rgb(hex).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); })
    .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  P.ratio = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };

  // ------------------------------------------------------------------ hybrids
  const RU = W5.RUNGS;
  const CUR_LIGHT = [[3, 0.45], [7, 0.24], [12, 0.14], [19, 0.09], [28, 0.055], [38, 0.035]];
  const closedD = (d) => /z\s*$/i.test(d);
  // Swap every focused solid shape (S.circle / disc, data-ink-glow="shape", closed + filled) for another ladder.
  // Runs inside the W5 innerHTML hook (inPost already set, so these writes never re-enter it).
  function swapDiscs(root, pal, build) {
    root.querySelectorAll('[data-ink-glow="shape"]').forEach((w) => {
      const lg = w.querySelector('g[data-w5hex]');
      if (!lg || lg.getAttribute('data-w5closed') !== '1' || lg.getAttribute('data-w5fill') !== '1') return;
      const d = lg.querySelector('path[data-w5ref]').getAttribute('d');
      w.innerHTML = build({ d, fill: true, w: 0, transform: lg.getAttribute('transform') || undefined }, lg.getAttribute('data-w5hex'), pal, { k: +lg.getAttribute('data-w5k') }).body;
    });
  }
  const ROSE_H = {
    id: 'rose-hyb', name: 'ROSE HYBRID PICK', dim: 0.38,
    rungs: W5.ROSE.B.rungs,                                   // text: one carrier rung → warm sunlit backing (B)
    ladder(sh, hex, pal, o) {
      if (!closedD(sh.d)) return W5.ROSE.A.ladder(sh, hex, pal, Object.assign({}, o, { rungs: CUR_LIGHT }));   // open wire: CURRENT ladder
      if (sh.fill) {                                          // bars / pips / bodies: A tight 4-rung, hue mix(hue, CREAM, .30)
        const g = W5.ROSE.A.ladder(sh, mix(hex, CREAM, 0.30), pal, o);
        g.body = g.body.replace(/data-w5hex="[^"]*"/, 'data-w5hex="' + hex + '"');   // keep the spot hue for the disc swap
        return g;
      }
      return W5.ROSE.A.ladder(sh, hex, pal, o);               // containers: rebuilt by post (B keyline)
    },
    post(root, pal) {
      W5.ROSE.B.post(root, pal);                              // containers → B keyline · SVG text → B backing
      swapDiscs(root, pal, W5.ROSE.B.ladder);                 // focal discs → B stock gap + spot keyline
    },
    postMath: W5.ROSE.B.postMath,                             // KaTeX → B backing, no halo
  };
  const NIGHT_H = {
    id: 'night-hyb', name: 'NIGHT HYBRID', dim: 0.42, crayon: W5.CRAYON.C, sumFix: true,
    rungs: (pal) => (pal.dark ? RU.NB : RU.RA),               // text + KaTeX: B core 2/5/10 + ambient pool, litInk glyphs
    ladder: W5.NIGHT.A.ladder,                                // wires, bars, pips: A tight 6-rung NA (reach 13)
    post(root, pal) {
      W5.NIGHT.A.post(root, pal);                             // containers: A litInk 2 px hairline + NA_RIM × .45
      swapDiscs(root, pal, W5.NIGHT.B.ladder);                // focal discs: B luminous core + ambient pool
    },
  };
  P.ROSE_CUR = W5.ROSE.cur; P.ROSE_H = ROSE_H; P.NIGHT_H = NIGHT_H;
  P.CUR_LIGHT = CUR_LIGHT;

  // ------------------------------------------------------------------ A1 scenes
  const scene = (id, draw) => ({ id: 'p2-' + id, dur: 2, seed: 41, layout: 'solo', static: true, draw });
  const hdr = (S, txt) => S.label(110, 108, txt, { size: 40, c: 'ink', anchor: 'start', preserveCase: true });
  const keep = (S, fn) => S.dim(false, fn);
  const figOf = (spec) => {
    const r = Ink.resolve(spec, { comp: 'static', target: 'slide' });
    if (!r.ok) throw new Error('resolve ' + spec.id + ': ' + r.errors[0]);
    return r.fig;
  };
  const stateOf = (fig, focus) => ({ data: fig.data, params: fig.params, variant: fig.variant, computed: fig.computed,
    reveal: 1, focus, liveP: focus == null ? undefined : 1, t: 0, live: focus != null, role: null, mark: undefined });

  P.a1Scenes = function (atlasLive, basePal) {
    const bp = basePal || 'night', sfx = bp === 'night' ? '' : '-' + bp;
    const blocks = figOf({ id: 'p2-blocks' + sfx, pattern: 'build-up', form: 'blocks', seed: 502, pal: bp, data: { arrange: 'row', blocks: [
      { kind: 'bars', name: 'raw', names: ['crow', 'fox', 'owl', 'hare'], values: [0.30, 0.60, 0.40, 0.20] },
      { kind: 'bars', name: 'share', names: ['crow', 'fox', 'owl', 'hare'], values: [0.20, 0.40, 0.27, 0.13], note: 'raw ÷ 1.50' } ] } });
    const pbar = figOf({ id: 'p2-pbar' + sfx, pattern: 'build-up', form: 'plot', variant: 'bar', seed: 7, pal: bp, data: { bars: [
      { name: 'wheat', value: 42 }, { name: 'rice', value: 31 }, { name: 'maize', value: 57 }, { name: 'barley', value: 12 }, { name: 'oats', value: 8 } ] } });
    const whole = figOf({ id: 'p2-whole' + sfx, pattern: 'build-up', form: 'whole', variant: 'bar', seed: 3, pal: bp, data: { parts: [
      { name: 'water', value: 62 }, { name: 'protein', value: 16 }, { name: 'fat', value: 16 }, { name: 'minerals', value: 6 } ] } });
    return [
      { key: 'trio', title: '2 · { live: 1 } trio (s-dim-live-clip: S.dim + disc + LIVE LABEL + KaTeX) + hero 62 % in c3 + c3 / c1 / c2 / c4 crayon chips', scene: scene('trio' + sfx, (S, t) => {
        // Atlas scene minus its header and its right S.clip panel (x >= 1238): a thin view over S that skips those
        // calls, so the hero panel takes that slot without hidden items under it.
        const skip = (x, y) => x >= 1238 || y < 150;
        const V = Object.create(S);
        V.plotBox = (x, y, ...a) => (skip(x, y) ? null : S.plotBox(x, y, ...a));
        V.label = (x, y, ...a) => (skip(x, y) ? null : S.label(x, y, ...a));
        V.clip = (b, fn) => (b && b.x >= 1238 ? null : S.clip(b, fn));
        atlasLive.draw(V, t);
        hdr(S, 'S.dim · { live: 1 } trio · hero 62 %');
        S.plotBox(1270, 220, 510, 700);
        keep(S, () => S.label(1525, 270, 'hero · c3', { size: 38, c: 'ink', anchor: 'middle', preserveCase: true }));
        S.g({ live: 1 }, () => S.num(1525, 470, 62, { dec: 0, unit: '%', size: 190, c: 'c3' }));
        [['c3', 1338], ['c1', 1458], ['c2', 1578], ['c4', 1698]].forEach(([c, x], i) => {
          keep(S, () => {
            S.crayon([[x - 50, 650], [x + 50, 650], [x + 50, 760], [x - 50, 760]], { c, seed: 70 + i });
            S.path([[x - 50, 650], [x + 50, 650], [x + 50, 760], [x - 50, 760], [x - 50, 650]], { sharp: true, c: 'ink', w: 'mark' });
            S.label(x, 810, c, { size: 34, c: 'ink', anchor: 'middle', preserveCase: true, font: 'num' });
          });
        });
        S.label(1525, 880, 'crayon C', { size: 34, c: 'mute', anchor: 'middle', preserveCase: true });
      }) },
      { key: 'blocks', title: '3 · blocks "bars": RAW (S.bar wax) → SHARE (crayon C whole) · Σ = 1.00 centred under SHARE', scene: scene('blocks' + sfx, (S) => {
        hdr(S, 'blocks · RAW → SHARE');
        // the blocks cards have a fixed size; lay them out in a 1080 x 480 box and scale 1.45x about (960, 540) → x 177..1743, y 192..888 so the row reads at sheet size
        // (no live item in this row, so no glow ladder is scaled)
        const k = 1.45;
        S.g({ x: 960 * (1 - k), y: 540 * (1 - k), scale: k }, () => Ink.formIn(S, blocks, { x: 420, y: 300, w: 1080, h: 480 }, stateOf(blocks, null)));
      }) },
      { key: 'bars', title: '4 · plot / bar (maize live) + whole / bar (water live) — native proportions, whole bar capped short and wide', scene: scene('bars' + sfx, (S) => {
        hdr(S, 'plot / bar · whole / bar');
        Ink.formIn(S, pbar, { x: 170, y: 170, w: 830, h: 830 }, stateOf(pbar, 2));
        Ink.formIn(S, whole, { x: 1050, y: 330, w: 790, h: 470 }, stateOf(whole, 0));
      }) },
      { key: 'roles', title: '5 · rocLinked (τ = 0.90) + attentionMap blend panel — subject c1 · opposer c2 · answer c3 · control c4', scene: scene('roles' + sfx, (S) => {
        hdr(S, 'rocLinked · attentionMap');
        Ink.comp.render(S, 'rocLinked', { x: 90, y: 160, w: 1080, h: 850 }, { size: 'm', state: { tau: 0.9, showAuc: true, parts: ['dist', 'roc'] } });
        Ink.comp.render(S, 'attentionMap', { x: 1190, y: 160, w: 650, h: 850 }, { size: 'm', state: { q1: 1.2, q2: 0.45, parts: ['blend'] } });
      }) },
    ];
  };
})(window);
