// W2-C Stage 1 prototype layer (NOT engine code). Every option is a plain Ink scene drawn only with the
// Wave 1 APIs that already landed in engine/: S.tag / S.tagBody (Soft Pastel pill), Ink.micro.cell (rounded stock
// cell + crayon tint + polarity pip), S.bar (wax bar), S.plotBox (live rim), S.focusGlow + S.g({ live, dim })
// (C1 neon ladder), S.pip, Ink.micro.bluntArrow / dimLine. Palette tokens only, seeded hashes, no filters.
(function (global) {
  'use strict';
  const M = () => Ink.micro;
  const P = (global.W2C = {});

  // ---------- deterministic helpers ----------
  function h01(str, seed) {
    let h = (2166136261 ^ (seed || 0)) >>> 0;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    h ^= h >>> 15; h = Math.imul(h, 2246822507) >>> 0; h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  }
  // a signed one-decimal embedding value in [-0.9, 0.9], never 0
  function emb(word, k, seed) {
    let v = Math.round((h01(word + '|' + k, seed) * 2 - 1) * 9) / 10;
    if (Math.abs(v) < 0.1) v = h01(word + k, seed + 1) > 0.5 ? 0.2 : -0.2;
    return v;
  }
  const fmt1 = (v) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
  const fmt2 = (v) => v.toFixed(2);
  const isDark = (palId) => Boolean(Ink.palette(palId).dark);

  function head(S, opt, sub) {
    S.label(960, 78, `${opt.key} · ${opt.name}`, { size: 48, font: 'display' });
    if (sub) S.label(960, 1030, sub, { size: 34, c: 'mute' });
  }
  function panelTag(S, x, y, str) { S.label(x, y, str, { size: 34, c: 'mute', anchor: 'start', preserveCase: true }); }

  // ======================================================================================================
  // GROUP 1 · Ink.detail.tokens — normal panel (left, never dims) + focused panel (right, token "cat" live)
  // ======================================================================================================
  const WORDS = ['the', 'small', 'cat', 'sat'];
  const TOK_C = ['c1', 'c4', 'c1', 'c4'];
  const FOC = 2;

  // A · pill + tint strip: the row reads "word -> its vector"; the strip carries no digits (shape of the idea only)
  function tokensA(S, box, focus) {
    const n = WORDS.length, step = box.h / n, dims = 5, cw = 80, gap = 10;
    const tagCx = box.x + 150, sx = box.x + 300;
    WORDS.forEach((w, i) => {
      const cy = box.y + step * (i + 0.5), live = focus && i === FOC;
      S.g({ live: live || undefined }, () => {
        S.tag(tagCx, cy, w, { c: TOK_C[i], size: 40, preserveCase: true, live });
        M().bluntArrow(S, [[tagCx + 92, cy], [sx - 20, cy]], { c: 'mute', w: 4, bar: false });
        for (let k = 0; k < dims; k++) {
          M().cell(S, { x: sx + k * (cw + gap), y: cy - cw / 2, w: cw, h: cw }, emb(w, k, 41), { maxAbs: 0.9, showVal: false, posC: 'c1', negC: 'c4', active: live });
        }
        if (live) S.focusGlow({ x: sx - 8, y: cy - cw / 2 - 8, w: dims * (cw + gap) - gap + 16, h: cw + 16, r: 22 }, { tok: 'c3', live: 1 });
      });
    });
  }
  // B · columns: tokens across, each becomes a vertical vector of signed values (the transformer-diagram reading)
  function tokensB(S, box, focus) {
    const n = WORDS.length, colW = box.w / n, dims = 4, ch = 86, cw = 128, gap = 10;
    const tagY = box.y + 70, y0 = box.y + 160;
    WORDS.forEach((w, i) => {
      const cx = box.x + colW * (i + 0.5), live = focus && i === FOC;
      S.g({ live: live || undefined }, () => {
        S.tag(cx, tagY, w, { c: TOK_C[i], size: 40, preserveCase: true, live });
        for (let k = 0; k < dims; k++) {
          M().cell(S, { x: cx - cw / 2, y: y0 + k * (ch + gap), w: cw, h: ch }, emb(w, k, 41), { maxAbs: 0.9, dec: 1, size: 36, posC: 'c1', negC: 'c4', active: live });
        }
        if (live) S.focusGlow({ x: cx - cw / 2 - 10, y: y0 - 10, w: cw + 20, h: dims * (ch + gap) - gap + 20, r: 24 }, { tok: 'c3', live: 1 });
      });
    });
    S.label(box.x + box.w / 2, y0 + dims * (ch + gap) + 40, 'each column = one embedding', { size: 34, c: 'mute', preserveCase: true });
  }
  // C · lookup rows: a tab-row mini plate per token, pill -> blunt arrow -> numbered cells; header names the dims
  function tokensC(S, box, focus) {
    const n = WORDS.length, dims = 4, cw = 100, ch = 74, gap = 10, hdr = 58;
    const rowH = (box.h - hdr) / n, sx = box.x + 330;
    for (let k = 0; k < dims; k++) S.label(sx + k * (cw + gap) + cw / 2, box.y + 30, `d${k + 1}`, { size: 34, c: 'mute', preserveCase: true });
    WORDS.forEach((w, i) => {
      const y = box.y + hdr + rowH * i, cy = y + rowH / 2, live = focus && i === FOC;
      S.plotBox(box.x + 10, y + 8, box.w - 20, rowH - 16, { seed: 300 + i, live: live || undefined, focusTok: 'c3' });
      S.g({ live: live || undefined }, () => {
        S.tag(box.x + 130, cy, w, { c: TOK_C[i], size: 40, preserveCase: true, live });
        M().bluntArrow(S, [[box.x + 228, cy], [sx - 18, cy]], { c: live ? 'c3' : 'mute', w: 4, bar: false });
        for (let k = 0; k < dims; k++) {
          M().cell(S, { x: sx + k * (cw + gap), y: cy - ch / 2, w: cw, h: ch }, emb(w, k, 41), { maxAbs: 0.9, dec: 1, size: 34, posC: 'c1', negC: 'c4', bar: false });
        }
      });
    });
  }
  function g1Scene(opt, drawFn) {
    return () => ({
      id: 'w2c-g1-' + opt.key, dur: 1, seed: 31, static: true,
      draw(S) {
        head(S, opt);
        S.g({ dim: false }, () => {
          const L = S.plotBox(70, 150, 870, 830, { seed: 11 });
          panelTag(S, 96, 186, 'normal');
          drawFn(S, { x: L.x + 20, y: L.y + 60, w: L.w - 40, h: L.h - 80 }, false);
        });
        const R = S.plotBox(980, 150, 870, 830, { seed: 12 });
        panelTag(S, 1006, 186, 'focused: cat');
        drawFn(S, { x: R.x + 20, y: R.y + 60, w: R.w - 40, h: R.h - 80 }, true);
      },
    });
  }
  P.g1 = [
    { key: 'A', name: 'PILL + TINT STRIP', cap: 'flat pill → arrow → 5 stock cells (tint + polarity pip, no digits) · focus: lit pill + strip ladder', sub: 'tint = value · pip = sign · compact, fits the 640 px atlas box' },
    { key: 'B', name: 'TOKEN COLUMNS', cap: 'pills across the top · each token drops a vertical vector of signed values · focus: lit column', sub: 'tokens across · vectors down · reads like a transformer diagram' },
    { key: 'C', name: 'LOOKUP ROWS', cap: 'tab-row mini plate per token · pill → arrow → numbered cells under d1..d4 · focus: lit row rim', sub: 'one plate per lookup · dims named once in the header' },
  ].map((o) => Object.assign(o, { make: g1Scene(o, { A: tokensA, B: tokensB, C: tokensC }[o.key]) }));

  // ======================================================================================================
  // GROUP 2 · Ink.detail.attention — query "cat" over keys the black cat sat down
  // ======================================================================================================
  const KEYS = ['the', 'black', 'cat', 'sat', 'down'];
  const WTS = [0.08, 0.36, 0.18, 0.28, 0.10];
  const QI = 2, TOP = 1;
  const KEY_C = ['c1', 'c4', 'c3', 'c2', 'c1'];

  // A · fan: one query pill above, ribbons to every key, ribbon width = weight, weight chip under each key
  function attA(S) {
    S.plotBox(80, 140, 1760, 860, { seed: 21 });
    S.label(960, 196, 'query', { size: 34, c: 'mute', preserveCase: true });
    const q = S.tag(960, 272, 'cat', { c: 'c3', size: 48, preserveCase: true, live: true });
    const xs = KEYS.map((_, i) => 300 + i * 330), ky = 640;
    KEYS.forEach((k, i) => {
      const w = WTS[i], live = i === TOP, x0 = q.anchors.bottom[0], y0 = q.anchors.bottom[1] + 8, x1 = xs[i], y1 = ky - 46;
      const pts = []; for (let s = 0; s <= 20; s++) { const t = s / 20, u = 1 - t; pts.push([u * u * u * x0 + 3 * u * u * t * x0 + 3 * u * t * t * x1 + t * t * t * x1, u * u * u * y0 + 3 * u * u * t * (y0 + 140) + 3 * u * t * t * (y1 - 140) + t * t * t * y1]); }
      S.g({ live: live || undefined, dim: live ? undefined : 0.6 }, () => {
        S.path(pts, { c: 'c3', w: 3 + 30 * w, a: 0.45 + 0.55 * (w / 0.36) });
        S.tag(x1, ky, k, { c: KEY_C[i], size: 40, preserveCase: true, live });
        M().cell(S, { x: x1 - 72, y: ky + 70, w: 144, h: 84 }, w, { maxAbs: 0.36, dec: 2, size: 38, posC: 'c3', active: live });
      });
    });
    S.label(960, 900, 'ribbon width = attention weight · weights add to 1', { size: 34, c: 'mute', preserveCase: true });
  }
  // B · split bar: one softmax bar of length 1, each key sits over its own share
  function attB(S) {
    S.plotBox(80, 140, 1760, 860, { seed: 22 });
    S.label(960, 200, 'how much does', { size: 34, c: 'mute', preserveCase: true });
    S.tag(960, 270, 'cat', { c: 'c3', size: 48, preserveCase: true });
    S.label(960, 340, 'look at each word?', { size: 34, c: 'mute', preserveCase: true });
    const bx = 260, bw = 1400, by = 560, bh = 76;
    let acc = 0; const mids = [];
    WTS.forEach((w) => { mids.push(bx + bw * (acc + w / 2)); acc += w; });
    S.bar(bx, by, bw, bh, WTS.map((w, i) => ({ frac: w, c: KEY_C[i], live: i === TOP || undefined })), { ticks: false });
    KEYS.forEach((k, i) => {
      const live = i === TOP, ty = 450;
      S.g({ live: live || undefined }, () => {
        S.tag(mids[i], ty, k, { c: KEY_C[i], size: 40, preserveCase: true, live });
        S.line(mids[i], ty + 40, mids[i], by - 10, { c: 'mute', w: 'guide' });
        S.label(mids[i], by + bh + 52, fmt2(WTS[i]), { size: 40, font: 'num', c: live ? 'c3' : 'ink' });
      });
    });
    M().dimLine(S, bx, by + bh + 130, bx + bw, by + bh + 130, { label: 'sum = 1.00', witness: true, noCut: true });
    S.label(960, 930, 'share of the bar = attention weight', { size: 34, c: 'mute', preserveCase: true });
  }
  // C · weight rows: query on the left, one row per key in sentence order, wax bar + value; top row lit
  function attC(S) {
    S.plotBox(80, 140, 1760, 860, { seed: 23 });
    S.label(300, 400, 'query', { size: 34, c: 'mute', preserveCase: true });
    const q = S.tag(300, 470, 'cat', { c: 'c3', size: 48, preserveCase: true });
    const rowH = 140, y0 = 220, kx = 720, bx = 860, bw = 640;
    KEYS.forEach((k, i) => {
      const cy = y0 + rowH * i + rowH / 2, live = i === TOP;
      S.plotBox(600, cy - 56, 1180, 112, { seed: 400 + i, live: live || undefined, focusTok: 'c3' });
      M().bluntArrow(S, [[q.anchors.right[0] + 16, q.anchors.right[1]], [470, cy], [580, cy]], { c: live ? 'c3' : 'mute', w: 3 + 14 * WTS[i], bar: false });
      S.g({ live: live || undefined }, () => {
        S.tag(kx, cy, k, { c: KEY_C[i], size: 40, preserveCase: true, live });
        S.bar(bx, cy - 22, bw, 44, WTS[i] / 0.4, { c: 'c3', ticks: false, live });
        S.label(1640, cy, fmt2(WTS[i]), { size: 44, font: 'num', c: live ? 'c3' : 'ink' });
      });
    });
    S.label(960, 960, 'bar length = weight (scale 0 – 0.40) · rows keep sentence order', { size: 34, c: 'mute', preserveCase: true });
  }
  function g2Scene(opt, fn) {
    return () => ({ id: 'w2c-g2-' + opt.key, dur: 1, seed: 32, static: true, draw(S) { head(S, opt); fn(S); } });
  }
  P.g2 = [
    { key: 'A', name: 'RIBBON FAN', cap: 'query pill above · ribbon width = weight · weight cell under each key · top key lit' },
    { key: 'B', name: 'SOFTMAX SPLIT BAR', cap: 'one bar of length 1 · each key pill sits over its own share · sum = 1 dim line' },
    { key: 'C', name: 'WEIGHT ROWS', cap: 'query → one tab row per key · wax bar + value · top row lit rim' },
  ].map((o) => Object.assign(o, { make: g2Scene(o, { A: attA, B: attB, C: attC }[o.key]) }));

  // ======================================================================================================
  // GROUP 3 · lesson QDRAW.bubble + QDRAW.pause + CALCDRAW.curve workline + v8 cut frame
  // ======================================================================================================
  const PAN = [[70, 140, 880, 430], [980, 140, 870, 430], [70, 600, 880, 410], [980, 600, 870, 410]];
  const ZV = [0.8, -1.2, 0.4];

  // ? badge placeholder (Stage 2 adopts W2-B's Ink.fx.qMark)
  function qBadge(S, style, x, y, r, dark) {
    if (style === 'A') {
      S.tagBody({ x: x - r * 0.45, y: y - r * 0.45, w: r * 0.9, h: r * 0.9 }, { c: 'c3', padX: r * 0.55, padY: r * 0.55 });
      S.label(x, y + 2, '?', { font: 'hand', size: Math.max(34, r * 1.4), c: 'ink', preserveCase: true });
    } else if (style === 'B') {
      S.pip(x, y, r, { c: 'c3', seed: 77 });
      S.label(x, y + 2, '?', { font: 'hand', size: Math.max(34, r * 1.4), c: 'paper', preserveCase: true });
    } else {
      S.pip(x, y, r, { c: 'c3', seed: 78, live: true });
      S.focusGlow({ x: x - r, y: y - r, w: 2 * r, h: 2 * r }, { tok: 'c3', live: 1 });
      S.label(x, y + 2, '?', { font: 'hand', size: Math.max(34, r * 1.4), c: dark ? 'deep' : 'paper', preserveCase: true });
    }
  }
  function zRow(S, x, y, live) {
    S.math(x - 50, y + 45, 'z', { size: 52 });
    ZV.forEach((v, i) => S.g({ live: live && i === 1 ? true : undefined }, () => M().cell(S, { x: x + i * 100, y, w: 90, h: 90 }, v, { maxAbs: 1.2, dec: 1, size: 36, posC: 'c1', negC: 'c4', active: live && i === 1 })));
  }

  function bubble(S, st, dark) {
    const [x, y] = PAN[0];
    S.plotBox(...PAN[0], { seed: 41 });
    panelTag(S, x + 24, y + 34, "QDRAW.bubble");
    zRow(S, x + 110, y + 260, st === 'C');
    const card = { x: x + 380, y: y + 90, w: 440, h: 96 }, txt = 'Which cell flips sign?';
    const tgt = [x + 110 + 145, y + 255];
    if (st === 'A') {
      S.tagBody(card, { c: 'c2', padX: 26, padY: 14 });
      [[card.x - 30, card.y + 120, 14], [card.x - 72, card.y + 150, 10], [card.x - 104, card.y + 170, 7]].forEach(([cx, cy, r], i) => S.pip(cx, cy, r, { c: 'c2', filled: false, seed: 90 + i }));
    } else if (st === 'B') {
      S.plotBox(card.x - 20, card.y - 12, card.w + 40, card.h + 24, { seed: 44 });
      S.tagBody({ x: card.x - 18, y: card.y, w: 2, h: card.h }, { c: 'c3', padX: 4, padY: 0 });
      M().bluntArrow(S, [[card.x - 34, card.y + card.h / 2 + 20], [tgt[0], card.y + card.h / 2 + 20], [tgt[0], tgt[1] - 14]], { c: 'ink', w: 4, bar: true });
    } else {
      S.tagBody(card, { c: 'paper2', padX: 26, padY: 14 });
      S.focusGlow({ x: card.x - 26, y: card.y - 14, w: card.w + 52, h: card.h + 28 }, { tok: 'c3', live: 1 });
      [[card.x - 30, card.y + 120, 13], [card.x - 70, card.y + 150, 9], [card.x - 100, card.y + 172, 6]].forEach(([cx, cy, r], i) => S.pip(cx, cy, r, { c: 'c3', seed: 95 + i, live: true }));
    }
    S.g({ dim: false }, () => {
      qBadge(S, st, st === 'B' ? card.x + card.w + 6 : card.x + 4, card.y + 4, 26, dark);
      S.label(card.x + card.w / 2 + 14, card.y + card.h / 2, txt, { font: 'hand', size: 40, c: 'ink', preserveCase: true });
    });
  }
  function pause(S, st, dark) {
    const [x, y, w, h] = PAN[1];
    S.g({ dim: false }, () => {
      S.plotBox(x, y, w, h, { seed: 42 });
      panelTag(S, x + 24, y + 34, 'QDRAW.pause');
      zRow(S, x + 140, y + 200, false);
      S.label(x + 640, y + 245, 'σ(z)', { size: 44, preserveCase: true });
      const deep = st !== 'A';
      S.rect(x + 6, y + 6, w - 12, h - 12, { w: 0, fill: 'solid', fc: deep ? 'deep' : 'paper', fillAlpha: st === 'A' ? 0.84 : st === 'B' ? 0.78 : 0.88, off: false, r: 10 });
      const txt = 'Guess σ(0.8) first', tc = deep ? (dark ? 'ink' : 'paper') : 'ink';
      if (st === 'A') {
        S.tagBody({ x: x + w / 2 - 210, y: y + 255, w: 420, h: 70 }, { c: 'c3', padX: 30, padY: 16 });
        qBadge(S, 'A', x + w / 2, y + 160, 40, dark);
        S.label(x + w / 2, y + 290, txt, { font: 'hand', size: 50, c: 'ink', preserveCase: true });
      } else if (st === 'B') {
        S.plotBox(x + w / 2 - 270, y + 110, 540, 240, { seed: 46 });
        qBadge(S, 'B', x + w / 2, y + 175, 40, dark);
        S.label(x + w / 2, y + 285, txt, { font: 'hand', size: 50, c: 'ink', preserveCase: true });
      } else {
        // spotlight: the asked-about cell is redrawn above the scrim, lit
        S.g({ live: true }, () => M().cell(S, { x: x + 140, y: y + 200, w: 90, h: 90 }, ZV[0], { maxAbs: 1.2, dec: 1, size: 36, posC: 'c1', active: true }));
        qBadge(S, 'C', x + w / 2 + 40, y + 140, 40, dark);
        S.label(x + w / 2 + 120, y + 260, txt, { font: 'hand', size: 50, c: tc, preserveCase: true });
      }
    });
  }
  function curve(S, st) {
    const [x, y, w, h] = PAN[2];
    S.plotBox(x, y, w, h, { seed: 43 });
    panelTag(S, x + 24, y + 34, 'CALCDRAW.curve');
    const ox = x + 470, oy = y + 330, sx = 110, sy = 230;
    const px = (v) => ox + v * sx, py = (v) => oy - v * sy;
    S.g({ dim: false }, () => {
      S.line(x + 90, oy, x + 830, oy, { c: 'mute', w: 'guide' });
      S.line(ox, y + 70, ox, oy + 10, { c: 'mute', w: 'guide' });
      const pts = []; for (let i = 0; i <= 40; i++) { const v = -3.4 + 6.8 * i / 40; pts.push([px(v), py(1 / (1 + Math.exp(-v)))]); }
      S.path(pts, { c: 'c2', w: 6 });
    });
    const av = 0.8, rv = 1 / (1 + Math.exp(-av)), P1 = [px(av), oy], P2 = [px(av), py(rv)], P3 = [ox, py(rv)];
    if (st === 'A') {
      S.line(P1[0], P1[1], P2[0], P2[1], { c: 'mute', w: 'guide', dash: true });
      S.line(P2[0], P2[1], P3[0] + 14, P3[1], { c: 'c3', w: 'mark', dash: true });
      S.pip(P2[0], P2[1], 16, { c: 'c3', seed: 5 });
      S.tag(P1[0], oy + 46, '0.8', { c: 'c1', size: 36 });
      S.tag(ox - 110, P3[1], '0.69', { c: 'c3', size: 40 });
    } else if (st === 'B') {
      M().dimLine(S, P2[0] + 40, oy, P2[0] + 40, P2[1], { label: 'σ', witness: true, noCut: true });
      S.line(P2[0], P2[1], P3[0] + 14, P3[1], { c: 'mute', w: 'guide', dash: true });
      S.pip(P2[0], P2[1], 15, { c: 'c3', filled: false, seed: 6 });
      S.label(P1[0], oy + 44, '0.8', { size: 38, font: 'num' });
      S.tag(ox - 110, P3[1], '0.69', { c: 'c3', size: 40 });
    } else {
      S.g({ live: true }, () => {
        S.line(P1[0], P1[1], P2[0], P2[1], { c: 'c3', w: 'mark', dash: true });
        S.line(P2[0], P2[1], P3[0] + 14, P3[1], { c: 'c3', w: 'mark', dash: true });
        S.pip(P2[0], P2[1], 17, { c: 'c3', seed: 7, live: true });
        S.tag(ox - 110, P3[1], '0.69', { c: 'c3', size: 40, live: true });
      });
      S.label(P1[0], oy + 44, '0.8', { size: 38, font: 'num' });
    }
  }
  function cut(S, st, dark) {
    const [x, y, w, h] = PAN[3];
    const cx = x + w / 2, cy = y + h / 2 + 20;
    const mat = () => { for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) M().cell(S, { x: cx - 150 + c * 100, y: cy - 95 + r * 100, w: 90, h: 90 }, emb('W', r * 3 + c, 7), { maxAbs: 0.9, dec: 1, size: 34, posC: 'c1', negC: 'c4' }); };
    if (st === 'A') {
      S.plotBox(x, y, w, h, { seed: 47 });
      S.tag(x + 110, y + 50, 'hero', { c: 'c3', size: 38, preserveCase: true });
      S.label(x + w - 24, y + h - 30, 'one object, centred', { size: 34, c: 'mute', anchor: 'end', preserveCase: true });
      mat();
    } else if (st === 'B') {
      S.plotBox(x, y, w, h, { seed: 48 });
      const k = 52, ix = x + 40, iy = y + 70, iw = w - 80, ih = h - 110;
      [[ix, iy, 1, 1], [ix + iw, iy, -1, 1], [ix, iy + ih, 1, -1], [ix + iw, iy + ih, -1, -1]].forEach(([a, b, sxx, syy]) => S.path([[a + sxx * k, b], [a, b], [a, b + syy * k]], { c: 'c3', w: 7 }));
      S.label(x + 30, y + 40, 'HERO', { size: 34, c: 'c3', anchor: 'start', font: 'display' });
      S.label(x + w - 24, y + 40, 'cut 3 / 10', { size: 34, c: 'mute', anchor: 'end', preserveCase: true });
      mat();
    } else {
      S.plotBox(x, y, w, h, { seed: 49, live: true, focusTok: 'c3' });
      for (let i = 0; i < 9; i++) {
        const sx = x + 40 + i * 92;
        S.cell(M().rrPts(sx, y + 18, 46, 22, 8), { hollow: true, fillAlpha: 1, lc: 'mute', w: 1.4 });
        S.cell(M().rrPts(sx, y + h - 40, 46, 22, 8), { hollow: true, fillAlpha: 1, lc: 'mute', w: 1.4 });
      }
      S.tag(x + 120, y + 84, 'hero', { c: 'c3', size: 38, preserveCase: true, live: true });
      S.g({ dim: false }, mat);
    }
  }
  function g3Scene(opt) {
    return (palId) => ({
      id: 'w2c-g3-' + opt.key, dur: 1, seed: 33, static: true,
      draw(S) { const d = isDark(palId); head(S, opt); bubble(S, opt.key, d); pause(S, opt.key, d); curve(S, opt.key, d); cut(S, opt.key, d); },
    });
  }
  P.g3 = [
    { key: 'A', name: 'SOFT PASTEL', cap: 'pastel pill bubble + hollow-pip tail · airy paper scrim + pill · tag pills on curve · plate + name tag' },
    { key: 'B', name: 'DRAFTING CARD', cap: 'stock card + c3 tab bar + blunt leader · deep scrim + stock card · dim line + crayon tag result · viewfinder corners' },
    { key: 'C', name: 'NEON SPOTLIGHT', cap: 'lit bubble + target glow · deep scrim with the asked cell lit through · lit workline · lit film-strip frame' },
  ].map((o) => Object.assign(o, { make: g3Scene(o) }));
})(window);
