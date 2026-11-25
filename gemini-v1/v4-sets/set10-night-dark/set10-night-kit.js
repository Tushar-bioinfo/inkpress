// V4 Set 10 kit: the Set 5 kit made dark-aware, page-local, before the Phase 3 engine port.
// Every override branches on PAL.dark; light palettes fall straight through to RisoPens / the Set 5 rules.
// Fixes for dark plates (night):
//   plotFill     deep dark stock (paper2 + indigo), muted chalky pastel strokes, dark low-alpha tooth;
//                never mixes #FBF7EE, never scatters white flecks (riso-pens.js plotFill is light-only).
//   plateShadow  deep indigo-black #070512 at 0.52 + dark grain, never the bright c4 plate.
//   pastelLayer  no #FBF7EE cloud blowout: dim chalk haze + low-alpha pastel strokes.
//   crayon/cell  flecks and dark-mix go toward deep indigo, not toward the cream ink; hues chalked (no neon).
//   dotPatch/heroTxt  chalked dots and plates; pencilizeHandText leads toward mute for cream-chalk grain.
// Tags kept: plotFill -> g[data-riso="stock"] rects; plateShadow -> g[data-riso="plate"].
//   const K = Set10Kit();  (palette from ?cand=A|B|C, default A)
(function () {
  'use strict';
  const DEEP = '#070512';
  // Night candidates. A is engine/tokens.json "night" as is; B and C are proposals.
  const NIGHT_B = {
    id: 'night-b', kind: 'dark · chalky indigo nocturne', dark: true,
    paper: '#17142E', paper2: '#221D42', ink: '#EFE4CC', mute: '#A39BC0',
    c1: '#6FC7BA', c2: '#E58A9A', c3: '#E8B65A', c4: '#8E9BE0',
    cat1: '#6FC7BA', cat2: '#E58A9A', cat3: '#E8B65A', cat4: '#8E9BE0',
  };
  const NIGHT_C = {
    id: 'night-c', kind: 'dark · warm slate nocturne', dark: true,
    paper: '#161B26', paper2: '#1F2533', ink: '#F2E6D0', mute: '#98A0B0',
    c1: '#7FCFAE', c2: '#E99A8C', c3: '#EDB34A', c4: '#B49BD6',
    cat1: '#7FCFAE', cat2: '#E99A8C', cat3: '#EDB34A', cat4: '#B49BD6',
  };
  // register the candidates in memory so ann-check knows their paper colours (tokens.json is not touched)
  if (window.Ink && Ink.tokens && Ink.tokens.palettes) {
    Ink.tokens.palettes['night-b'] = NIGHT_B;
    Ink.tokens.palettes['night-c'] = NIGHT_C;
  }
  const CANDS = {
    A: { key: 'night', name: 'A · TOKENS NIGHT' },
    B: { key: 'night-b', name: 'B · CHALKY INDIGO' },
    C: { key: 'night-c', name: 'C · WARM SLATE' },
  };

  window.Set10Kit = function (opt) {
  opt = opt || {};
  const Q = new URLSearchParams(location.search);
  const CAND = (opt.cand || Q.get('cand') || 'A').toUpperCase();
  const CI = CANDS[CAND] || CANDS.A;
  const PAL = Ink.tokens.palettes[CI.key];
  const DARK = !!PAL.dark;
  const PI_ = +(Q.get('pi') || 0.6);
  const RP = window.RisoPens, f = RP.f, rng = RP.rng, pathD = RP.pathD, mix = RP.mixHex;
  const TAU = Math.PI * 2;
  // chalk: pull a hue a little toward mute so bright inks read as matte pigment, not neon
  const chalk = (h, t) => (DARK ? mix(h, PAL.mute, t == null ? 0.16 : t) : h);
  const deepPaper = DARK ? mix(PAL.paper, DEEP, 0.35) : PAL.paper;

  const defs = [];
  let uid = 0, seedN = 10;
  const S = () => (seedN += 7);
  function pen(pts, o) {
    o = o || {};
    const tag = `data-k="line" data-n="${o.n || 'stroke'}" data-pts="${pts.map((p) => f(p[0]) + ',' + f(p[1])).join(' ')}"${o.closed ? ' data-closed="1"' : ''}`;
    return `<g ${tag}>` + RP.draw('sketch', 'soft', pts, Object.assign({ paper: PAL.paper, c: PAL.ink, w: 4, seed: S() }, o)) + '</g>';
  }
  function area(d, k, n) { return `<path data-k="${k || 'area'}" data-n="${n || ''}" d="${d}" fill="none" fill-rule="evenodd" stroke="none"/>`; }
  function seg(a, b, o) { return pen([a, b], Object.assign({ exact: true, overshoot: 8, n: 'edge' }, o)); }
  function edges(x, y, w, h, o) {
    return seg([x, y], [x + w, y], o) + seg([x + w, y], [x + w, y + h], o) + seg([x + w, y + h], [x, y + h], o) + seg([x, y + h], [x, y], o);
  }
  function rect(x, y, w, h) { return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]; }
  function bbox(pts) {
    const b = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    pts.forEach((p) => { b.x0 = Math.min(b.x0, p[0]); b.y0 = Math.min(b.y0, p[1]); b.x1 = Math.max(b.x1, p[0]); b.y1 = Math.max(b.y1, p[1]); });
    return b;
  }
  function clip(d) { const id = 'c' + (uid++); defs.push(`<clipPath id="${id}"><path d="${d}"/></clipPath>`); return id; }
  function txt(x, y, s, o) {
    o = o || {};
    const fam = o.font === 'num' ? "'Big Shoulders Display', sans-serif" : o.font === 'hand' ? "'Shantell Sans', cursive" : "'Space Mono', monospace";
    const wt = o.font === 'num' ? 900 : o.font === 'hand' ? 600 : 700, ls = o.font === 'mono' || !o.font ? 2 : 0;
    return `<text data-k="text" data-font="${o.font || 'mono'}" x="${f(x)}" y="${f(y)}" text-anchor="${o.anchor || 'middle'}" font-family="${fam}" font-weight="${o.wt || wt}" font-size="${o.size || 44}" letter-spacing="${ls}" fill="${o.c || PAL.ink}"${o.op ? ` fill-opacity="${o.op}"` : ''}${o.rot ? ` transform="rotate(${o.rot} ${f(x)} ${f(y)})"` : ''}>${s}</text>`;
  }
  // Hero: c1 plate (+6,+5) under c3. Dark: chalked plates, under-plate a touch lower so the c3 face stays crisp.
  function heroTxt(x, y, s, size, anchor) {
    const under = DARK ? chalk(PAL.c1, 0.1) : PAL.c1, top = DARK ? mix(PAL.c3, PAL.ink, 0.12) : PAL.c3, uop = DARK ? 0.5 : 0.6;
    return `<text x="${f(x + 6)}" y="${f(y + 5)}" text-anchor="${anchor || 'middle'}" font-family="'Big Shoulders Display', sans-serif" font-weight="900" font-size="${size}" fill="${under}" fill-opacity="${uop}">${s}</text>`
      + `<text data-k="hero" data-font="num" x="${f(x)}" y="${f(y)}" text-anchor="${anchor || 'middle'}" font-family="'Big Shoulders Display', sans-serif" font-weight="900" font-size="${size}" fill="${top}">${s}</text>`;
  }
  // Crayon colouring-in. Dark: wax in chalked hue, flecks are deep stock (not cream), dark-mix toward indigo-black.
  function crayon(pts, hue0, o) {
    o = o || {};
    const hue = chalk(hue0);
    const mis = o.mis == null ? 3 : o.mis, sp = pts.map((p) => [p[0] + mis, p[1] + mis]), d = pathD(sp, true), b = bbox(sp), R = rng(o.seed || S());
    const ang = (o.ang == null ? -24 : o.ang) * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, rad = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2 + 10;
    const gap = o.gap || 5.5, X = (u, v) => [cx + u * ca - v * sa, cy + u * sa + v * ca];
    const wop = (o.op || 0.3) * (DARK ? 1.25 : 1);
    let zig = '', run = [], rows = 0, dir = 1;
    for (let v = -rad; v < rad; v += gap * (0.75 + 0.5 * R())) {
      const a = -rad - 8 + R() * 10, z = rad + 8 - R() * 10;
      run.push(X(dir > 0 ? a : z, v), X(dir > 0 ? z : a, v + gap * 0.35));
      dir = -dir; rows++;
      if (rows % 7 === 0) { zig += `<path d="${pathD(run, false)}" stroke-width="${f(3 + R() * 1.6)}" stroke-opacity="${(wop * (0.75 + 0.5 * R())).toFixed(2)}"/>`; run = [run[run.length - 1]]; }
    }
    if (run.length > 1) zig += `<path d="${pathD(run, false)}" stroke-width="3.5" stroke-opacity="${wop.toFixed(2)}"/>`;
    let fl = '';
    const n = Math.round((b.x1 - b.x0) * (b.y1 - b.y0) / 110), dark = DARK ? mix(hue, DEEP, 0.45) : mix(hue, PAL.ink, 0.4);
    const flk = DARK ? deepPaper : PAL.paper;
    for (let i = 0; i < n; i++) {
      const x = b.x0 + R() * (b.x1 - b.x0), y = b.y0 + R() * (b.y1 - b.y0), L = 6 + R() * 16, far = ((x - b.x0) / (b.x1 - b.x0 + 1) + (y - b.y0) / (b.y1 - b.y0 + 1)) / 2;
      const isDark = R() < 0.08 + 0.45 * far;
      const op = isDark ? 0.12 + 0.2 * R() : (DARK ? 0.18 + 0.22 * R() : 0.25 + 0.3 * R());
      fl += `<path d="M${f(x)} ${f(y)}l${f(ca * L)} ${f(sa * L)}" stroke="${isDark ? dark : flk}" stroke-opacity="${op.toFixed(2)}" stroke-width="${f(1 + R() * 1.3)}"/>`;
    }
    const cid = clip(d), a = o.a == null ? (DARK ? 0.26 : 0.2) : o.a;
    return area(d, 'area', o.n || 'fill') + `<path d="${d}" fill="${hue}" fill-opacity="${a}"/>`
      + `<g clip-path="url(#${cid})" fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="${hue}">${zig}</g>${fl}</g>`;
  }

  // ---------- plate shadow (dark-aware copy of riso-pens.js plateShadow) ----------
  let shUid = 0;
  function plateShadow(dIn, dOut, b, seed, cutW) {
    if (!DARK) return RP.plateShadow(dIn, dOut, b, seed, PAL, cutW);
    const R = rng(seed), id = 'n10sh' + (shUid++) + '_' + seed, n = Math.round((b.x1 - b.x0) * (b.y1 - b.y0) / 40);
    const grainA = DEEP, grainB = mix(PAL.paper2, DEEP, 0.3);
    let s = '';
    for (let i = 0; i < n; i++) {
      const x = b.x0 + R() * (b.x1 - b.x0), y = b.y0 + R() * (b.y1 - b.y0), L = 10 + R() * 26, a = (-9 + (R() - 0.5) * 7) * Math.PI / 180;
      const useA = R() < 0.6;
      s += `<path d="M${f(x)} ${f(y)}L${f(x + Math.cos(a) * L)} ${f(y + Math.sin(a) * L)}" stroke="${useA ? grainA : grainB}" stroke-opacity="${(useA ? 0.16 + R() * 0.2 : 0.10 + R() * 0.14).toFixed(2)}" stroke-width="${f(1.2 + R() * 1.2)}"/>`;
    }
    const def = `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="1920" height="1080"><path d="${dOut}" fill="#fff"/>`
      + `<path d="${dIn}" fill="#000" stroke="#000" stroke-width="${cutW || 4}" stroke-linejoin="round"/></mask>`;
    const body = `<g mask="url(#${id})" data-riso="plate"><rect x="${f(b.x0 - 4)}" y="${f(b.y0 - 4)}" width="${f(b.x1 - b.x0 + 8)}" height="${f(b.y1 - b.y0 + 8)}"`
      + ` fill="${DEEP}" fill-opacity="0.52"/><g fill="none" stroke-linecap="round">${s}</g></g>`;
    return { def, body };
  }
  function shadowBox(x, y, w, h) {
    const o2 = RP.SH_OFF;
    const s = plateShadow(RP.rrectD(x, y, w, h, 6), RP.rrectD(x + o2, y + o2, w, h, 6), { x0: x + o2, y0: y + o2, x1: x + w + o2, y1: y + h + o2 }, S(), 5);
    defs.push(s.def);
    return area(pathD(rect(x + o2, y + o2, w, h), true), 'shadow', 'shadow') + area(pathD(rect(x, y, w, h), true), 'hole') + s.body;
  }
  function shadowPoly(pts) {
    const off = RP.SH_OFF, sh = pts.map((p) => [p[0] + off, p[1] + off]), b = bbox(sh);
    const s = plateShadow(pathD(pts, true), pathD(sh, true), b, S(), 5);
    defs.push(s.def);
    return area(pathD(sh, true), 'shadow', 'shadow') + area(pathD(pts, true), 'hole') + s.body;
  }

  // ---------- Soft Pastel plot stock (dark-aware copy of riso-pens.js plotFill) ----------
  let plotUid = 0;
  const plotCache = {};
  function plotFill(x, y, w, h, o) {
    if (!DARK) return RP.plotFill(x, y, w, h, PAL, defs, o);
    o = o || {};
    const seed = o.seed || 701;
    // deep stock: one step lighter than the page (paper2) pulled toward indigo-black, so the box reads as a sheet
    const base = mix(mix(PAL.paper2, DEEP, 0.18), PAL.c4, 0.03);
    const key = [PAL.id, seed].join('|');
    let id = plotCache[key];
    if (!id) {
      const N = 512, R = rng(seed), cv = document.createElement('canvas'); cv.width = N; cv.height = N;
      const c = cv.getContext('2d');
      c.fillStyle = base; c.fillRect(0, 0, N, N);
      c.lineCap = 'round';
      // muted chalky pastels: low mixes of the inks into the stock, plus a deeper indigo stroke for depth
      const tints = [
        mix(base, chalk(PAL.c1, 0.3), 0.20),
        mix(base, chalk(PAL.c2, 0.3), 0.18),
        mix(base, chalk(PAL.c4, 0.3), 0.20),
        mix(base, PAL.ink, 0.10),
        mix(base, DEEP, 0.45),
      ];
      const rgbOf = (h2) => RP.hex2rgb(h2).join(',');
      const wrap = (fn) => { for (let dx = -N; dx <= N; dx += N) for (let dy = -N; dy <= N; dy += N) fn(dx, dy); };
      for (let n = 0; n < 700; n++) {
        const sx0 = R() * N, sy0 = R() * N, ang = (-30 + (R() - 0.5) * 30) * Math.PI / 180;
        const k = 3 + Math.floor(R() * 3), gap = 5 + R() * 3, L = 30 + R() * 60;
        const col = tints[Math.floor(R() * tints.length)], al = 0.10 + R() * 0.14;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        for (let i = 0; i < k; i++) {
          const off = (i - k / 2) * gap, sx = sx0 - sa * off, sy = sy0 + ca * off, l = L * (0.6 + R() * 0.6);
          c.strokeStyle = `rgba(${rgbOf(col)},${al.toFixed(3)})`;
          c.lineWidth = 3 + R() * 4;
          wrap((dx, dy) => { c.beginPath(); c.moveTo(sx + dx, sy + dy); c.lineTo(sx + dx + ca * l, sy + dy + sa * l); c.stroke(); });
        }
      }
      // tooth: mostly dark pits (the stock showing through), a few faint chalk-dust grains; no white flecks
      for (let t = 0; t < 11000; t++) {
        const pit = R() < 0.78, sz = 0.8 + R() * 1.2;
        c.fillStyle = pit
          ? `rgba(${rgbOf(DEEP)},${(0.10 + R() * 0.16).toFixed(3)})`
          : `rgba(${rgbOf(PAL.ink)},${(0.025 + R() * 0.04).toFixed(3)})`;
        c.fillRect(R() * N, R() * N, sz, sz);
      }
      for (let s2 = 0; s2 < 90; s2++) {
        c.fillStyle = `rgba(${rgbOf(DEEP)},${(0.25 + R() * 0.3).toFixed(2)})`;
        c.beginPath(); c.arc(R() * N, R() * N, 0.5 + R() * 0.8, 0, TAU); c.fill();
      }
      id = 'n10_plot_' + (++plotUid) + '_' + seed;
      defs.push(`<pattern id="${id}" patternUnits="userSpaceOnUse" width="${N}" height="${N}"><image href="${cv.toDataURL('image/png')}" width="${N}" height="${N}"/></pattern>`);
      plotCache[key] = id;
    }
    return '<g data-riso="stock">'
      + `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${base}"/>`
      + `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="url(#${id})"/></g>`;
  }
  function plotBox(x, y, w, h) { return shadowBox(x, y, w, h) + plotFill(x, y, w, h); }

  // ---------- small bodies via RisoPens.cell, dark-aware ----------
  // Dark: hue chalked; the cell's dark-mix (hue -> pal.ink) is pointed at indigo-black by handing cell a palette whose
  // ink is DEEP; flecks are deep stock; the outline stays cream (lc) or the chalked hue for tiny bodies.
  function cell(pts, hue0, o) {
    o = Object.assign({ clip }, o || {});
    if (!DARK) return RP.cell(pts, hue0, PAL, o).body;
    const hue = o.raw ? hue0 : chalk(hue0), small = (o.k || 1) < 1;
    const cpal = Object.assign({}, PAL, { ink: DEEP, c4: chalk(PAL.c4, 0.2) });
    if (!o.hollow) o.paper = deepPaper;
    if (o.lc == null) o.lc = small ? chalk(hue0, 0.05) : PAL.ink;
    else o.lc = o.lc === PAL.ink ? PAL.ink : chalk(o.lc);
    if (o.a == null) o.a = 0.5;
    return RP.cell(pts, hue, cpal, o).body;
  }
  function pip(cx, cy, r, color, filled, R) {
    const sd = R ? Math.floor(R() * 1e6) + 1 : S();
    return cell(RP.blobPts(cx, cy, r, sd, 9), color, { k: Math.min(1, r / 8), hollow: !filled, seed: sd, lc: color, n: 'pip' });
  }

  // Riso dot patch behind the hero (dark: chalked c1, lower dot alpha so the c3 face stays the brightest thing)
  function dotPatch(x, y, w, h) {
    const R = rng(S()), pts = [];
    for (let i = 0; i < 48; i++) {
      const a = i / 48 * TAU, c = Math.cos(a), s = Math.sin(a);
      const k = 1 / Math.max(Math.abs(c) / (w / 2), Math.abs(s) / (h / 2));
      const r = Math.min(k, Math.hypot(w, h)) * (0.96 + R() * 0.06);
      pts.push([x + w / 2 + c * Math.min(r, w / 2 + 2), y + h / 2 + s * Math.min(r, h / 2 + 2)]);
    }
    const d = pathD(pts, true);
    let dots = '';
    const pitch = 9, ang = 18 * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang), Rr = Math.hypot(w, h) / 2 + 10;
    for (let u = -Rr; u <= Rr; u += pitch) for (let v = -Rr; v <= Rr; v += pitch) {
      const px = x + w / 2 + u * ca - v * sa, py = y + h / 2 + u * sa + v * ca;
      dots += `M${f(px + 2.5)} ${f(py)}a2.5 2.5 0 1 0 -5 0a2.5 2.5 0 1 0 5 0`;
    }
    const col = DARK ? chalk(PAL.c1, 0.22) : PAL.c1, fo = DARK ? 0.12 : 0.10, dop = DARK ? 0.30 : 0.42;
    return area(d, 'patch', 'hero patch') + `<path d="${d}" fill="${col}" fill-opacity="${fo}"/><g clip-path="url(#${clip(d)})"><path d="${dots}" fill="${col}" fill-opacity="${dop}"/></g>`;
  }
  function frame() {
    let s = pen(RP.resample(rect(36, 36, 1848, 1008), 12, true), { w: 8, closed: true, n: 'frame' });
    s += pen(RP.resample(rect(52, 52, 1816, 976), 12, true), { w: 2.4, closed: true, op: 0.7, n: 'frame' });
    [[52, 52, 1, 1], [1868, 52, -1, 1], [52, 1028, 1, -1], [1868, 1028, -1, -1]].forEach(([x, y, sx, sy]) => {
      for (let k = 0; k < 2; k++) s += seg([x + sx * (14 + k * 9), y + sy * 4], [x + sx * 4, y + sy * (14 + k * 9)], { w: 2.6, overshoot: 0 });
    });
    [[18, 18], [18, 1062]].forEach(([x, y]) => {
      const c = []; for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; c.push([x + 8 * Math.cos(a), y + 8 * Math.sin(a)]); }
      s += pen(c, { w: 2, closed: true, exact: true }) + seg([x - 13, y], [x + 13, y], { w: 2, overshoot: 0 }) + seg([x, y - 13], [x, y + 13], { w: 2, overshoot: 0 });
    });
    return s;
  }

  // ---------- background: paper, tooth, oil-pastel sky, calm band under figures ----------
  function noise2(seed, cell2) {
    const at = (i, j) => rng(seed * 7919 + i * 374761 + j * 668265)();
    const sm = (t) => t * t * (3 - 2 * t);
    return (x, y) => {
      const u = x / cell2, v = y / cell2, i = Math.floor(u), j = Math.floor(v), fu = sm(u - i), fv = sm(v - j);
      const a = at(i, j), b = at(i + 1, j), c2 = at(i, j + 1), d = at(i + 1, j + 1);
      return a + (b - a) * fu + (c2 - a) * fv + (a - b - c2 + d) * fu * fv;
    };
  }
  function pastelLayer(W, figs) {
    const off = document.createElement('canvas'); off.width = 1920; off.height = 1080;
    const c = off.getContext('2d'), R = rng(4242);
    const mass = noise2(11, 340), mass2 = noise2(12, 130), hue = noise2(13, 420), flow = noise2(14, 520);
    const cols = DARK ? {
      // dark: pastel inks barely into the paper; "cream" clouds become a dim chalk haze, sand a deep indigo
      pink: mix(PAL.paper, chalk(PAL.c2, 0.3), 0.22), pinkD: mix(PAL.paper, chalk(PAL.c2, 0.3), 0.34),
      lilac: mix(PAL.paper, chalk(PAL.c4, 0.3), 0.22), lilacD: mix(PAL.paper, chalk(PAL.c1, 0.3), 0.24),
      cream: mix(PAL.paper2, PAL.ink, 0.12), sand: mix(PAL.paper2, DEEP, 0.35),
    } : {
      pink: mix(PAL.paper, PAL.c1, 0.26), pinkD: mix(PAL.paper, PAL.c1, 0.42),
      lilac: mix(PAL.paper, PAL.c2, 0.2), lilacD: mix(PAL.paper, PAL.c4, 0.34),
      cream: '#FBF7EE', sand: mix(PAL.paper2, PAL.ink, 0.05),
    };
    const kA = DARK ? 0.85 : 1; // dark: slightly lower stroke alpha so the sky never glows
    c.lineCap = 'round';
    const cluster = (x, y, ang, k, gap, L, wd, col, al) => {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      c.strokeStyle = col;
      for (let i = 0; i < k; i++) {
        const o = (i - k / 2) * gap, sx = x - sa * o + ca * (R() - 0.5) * L * 0.3, sy = y + ca * o + sa * (R() - 0.5) * L * 0.3;
        const l = L * (0.6 + R() * 0.6), bend = (R() - 0.5) * l * 0.12;
        c.globalAlpha = al * kA * (0.6 + R() * 0.5); c.lineWidth = wd * (0.7 + R() * 0.6);
        c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(sx + ca * l / 2 - sa * bend, sy + sa * l / 2 + ca * bend, sx + ca * l, sy + sa * l); c.stroke();
      }
    };
    const M = (x, y) => Math.min(1, Math.max(0, (mass(x, y) * 0.8 + mass2(x, y) * 0.3 - 0.3) * 1.6));
    const calmAt = (x, y) => Math.max(0, 1 - 0.95 * W(figs, x, y));
    const flowAt = (x, y) => (-30 + (flow(x, y) - 0.5) * 50) * Math.PI / 180;
    for (let n = 0; n < 7000; n++) {
      const x = R() * 1920, y = R() * 1080, m = M(x, y), calm = calmAt(x, y);
      if (R() > (1 - m) * calm * 0.9) continue;
      const h = hue(x, y), col = h < 0.45 ? (R() < 0.8 ? cols.lilac : cols.sand) : h > 0.55 ? (R() < 0.8 ? cols.pink : cols.sand) : (R() < 0.5 ? cols.pink : cols.lilac);
      cluster(x, y, flowAt(x, y) + (R() < 0.18 ? 0.9 : 0), 3 + Math.floor(R() * 4), 5 + R() * 4, 50 + R() * 90, 5 + R() * 5, col, 0.42);
    }
    for (let n = 0; n < 9000; n++) {
      const x = R() * 1920, y = R() * 1080, m = M(x, y), calm = calmAt(x, y);
      if (R() > m * calm) continue;
      const col = R() < (DARK ? 0.45 : 0.7) ? cols.cream : R() < 0.6 ? cols.sand : (hue(x, y) > 0.5 ? cols.pink : cols.lilac);
      cluster(x, y, flowAt(x, y) + (R() - 0.5) * 1.2, 3 + Math.floor(R() * 4), 3.5 + R() * 3, 22 + R() * 40, 3 + R() * 4, col, DARK ? 0.4 : 0.55);
    }
    for (let n = 0; n < 6000; n++) {
      const x = R() * 1920, y = R() * 1080, m = M(x, y), edge = Math.max(0, 1 - Math.abs(m - 0.35) / 0.18), calm = calmAt(x, y);
      if (R() > edge * calm * 0.55) continue;
      const col = hue(x, y) > 0.5 ? (R() < 0.6 ? cols.pinkD : cols.pink) : (R() < 0.6 ? cols.lilacD : cols.lilac);
      cluster(x, y, flowAt(x, y) - 0.25, 3 + Math.floor(R() * 3), 3.5 + R() * 2, 18 + R() * 30, 2.5 + R() * 2.5, col, 0.5);
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 220000; i++) { c.fillStyle = `rgba(0,0,0,${(0.45 + R() * 0.55).toFixed(2)})`; const sz = 0.8 + R() * 1.6; c.fillRect(R() * 1920, R() * 1080, sz, sz * (0.6 + R() * 0.8)); }
    c.globalCompositeOperation = 'source-over';
    return off;
  }
  function paintBg(figs) {
    const c = document.getElementById('bg').getContext('2d'), R = rng(7);
    const rgb = (h) => RP.hex2rgb(h).join(',');
    c.fillStyle = PAL.paper; c.fillRect(0, 0, 1920, 1080);
    c.fillStyle = `rgba(${rgb(PAL.paper2)},0.34)`; for (let i = 0; i < 9500; i++) { const s = 1 + R() * 1.4; c.fillRect(R() * 1920, R() * 1080, s, s); }
    // tooth: light paper gets ink specks; dark paper gets deep pits plus a whisper of chalk dust
    if (DARK) {
      c.fillStyle = `rgba(${rgb(DEEP)},0.22)`; for (let i = 0; i < 6000; i++) { const s = 1 + R() * 1.2; c.fillRect(R() * 1920, R() * 1080, s, s); }
      c.fillStyle = `rgba(${rgb(PAL.ink)},0.016)`; for (let i = 0; i < 3000; i++) { const s = 1 + R() * 1.1; c.fillRect(R() * 1920, R() * 1080, s, s); }
    } else {
      c.fillStyle = `rgba(${rgb(PAL.ink)},0.026)`; for (let i = 0; i < 4500; i++) { const s = 1 + R() * 1.1; c.fillRect(R() * 1920, R() * 1080, s, s); }
    }
    const sm = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
    const W = (boxes, x, y) => boxes.reduce((m, b) => {
      const dx = Math.max(b.x - x, 0, x - (b.x + b.w)), dy = Math.max(b.y - y, 0, y - (b.y + b.h));
      return Math.max(m, 1 - sm(-30, 70, Math.hypot(dx, dy)));
    }, 0);
    c.save(); c.globalAlpha = PI_; c.drawImage(pastelLayer(W, figs), 0, 0); c.restore();
    // calm band behind each figure group: the page's own paper, blurred (dark: the paper itself, a hair deeper)
    c.save(); c.filter = 'blur(22px)'; c.fillStyle = `rgba(${rgb(DARK ? mix(PAL.paper, DEEP, 0.12) : PAL.paper)},0.7)`;
    figs.forEach((b) => { c.beginPath(); c.roundRect(b.x - 18, b.y - 18, b.w + 36, b.h + 36, 60); c.fill(); });
    c.restore();
  }

  // Hand notes in Soft 4B pencil. Dark: the lead tone drifts toward mute so cream reads as chalk, not as a glow.
  function ready(before) {
    return document.fonts.ready.then(() => (before ? before() : null)).then(() => document.fonts.ready).then(() => {
      const hp = DARK ? Object.assign({}, PAL, { ink: mix(PAL.ink, PAL.mute, 0.45) }) : PAL;
      RP.pencilizeHandText(document.getElementById('fg'), hp);
      return true;
    });
  }
  return {
    PAL, DARK, CAND, NAME: CI.name, RP, f, rng, pathD, mix, chalk, TAU, defs, S, pen, area, seg, edges, rect, bbox, clip, txt, heroTxt,
    crayon, shadowBox, shadowPoly, plotFill, plotBox, cell, pip, dotPatch, frame, paintBg, ready, DEEP,
  };
  };
  window.Set10Kit.CANDS = CANDS;
})();
