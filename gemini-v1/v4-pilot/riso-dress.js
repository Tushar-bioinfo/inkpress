// V4 pilot (page-local): "dress" a rendered still with the chosen riso recipe, without touching the engine.
//   1. Crayon grain over every coloured body fill >= 60 px (pip grids and paper panels are skipped).
//      Hue streaks everywhere, darker streaks ramping in on the far side from the top-left light.
//   2. Small misregistration: body fills shift (+3, +3) under their outlines; lines and digits stay exact.
//   3. Corner shadow: an L-shaped band of hand-ruled 45 deg ink strokes along the right and bottom edges,
//      chamfered at both ends like a real offset shadow, ragged outer edge.
// Call window.__risoDress() once the frame is final (stills only; the engine port comes after approval).
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mixHex(a, b, t) {
    const A = hex2rgb(a), B = hex2rgb(b);
    return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
  }
  const f = (v) => Math.round(v * 10) / 10;
  function el(tag, attrs) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }

  // Seamless crayon tile: short directional strokes, each drawn at its wrapped copies too.
  function grainTile(id, color, seed, density, opLo, opHi) {
    const T = 220, R = rng(seed), p = el('pattern', { id, width: T, height: T, patternUnits: 'userSpaceOnUse' });
    const g = el('g', { fill: 'none', stroke: color, 'stroke-linecap': 'round' });
    const n = Math.round(T * T / density);
    let d = '';
    const byOp = {};
    for (let i = 0; i < n; i++) {
      const x = R() * T, y = R() * T, ang = (-9 + (R() - 0.5) * 7) * Math.PI / 180, L = 12 + R() * 40;
      const x2 = x + Math.cos(ang) * L, y2 = y + Math.sin(ang) * L, bend = (R() - 0.5) * 3;
      const op = (opLo + (opHi - opLo) * R()).toFixed(2), w = (1.1 + R() * 1.5).toFixed(1);
      const key = op + '|' + w;
      for (const ox of [-T, 0, T]) for (const oy of [-T, 0, T]) {
        if (Math.max(x, x2) + ox < -4 || Math.min(x, x2) + ox > T + 4 || y + oy < -6 || y + oy > T + 6) continue;
        (byOp[key] = byOp[key] || []).push(`M${f(x + ox)} ${f(y + oy)}Q${f((x + x2) / 2 + ox)} ${f((y + y2) / 2 + bend + oy)} ${f(x2 + ox)} ${f(y2 + oy)}`);
      }
    }
    for (const key in byOp) {
      const [op, w] = key.split('|');
      g.appendChild(el('path', { d: byOp[key].join(''), 'stroke-opacity': op, 'stroke-width': w }));
    }
    p.appendChild(g);
    return p;
  }

  function cornerShadow(box, seed, ink) {
    const R = rng(seed);
    const off = Math.max(8, Math.min(16, 0.035 * Math.min(box.w, box.h) + 6));
    const x0 = box.x, y0 = box.y, x1 = box.x + box.w, y1 = box.y + box.h;
    const g = el('g', { fill: 'none', stroke: ink, 'stroke-linecap': 'round', 'data-riso': 'corner' });
    // Shadow region = (box shifted by off) minus box: right strip + bottom strip, chamfered 45 deg ends.
    // Ruled strokes at 45 deg (down-left), spaced 5 px, each clipped to the strip with a ragged outer end.
    const gap = 5;
    // Sample 45 deg lines across the shadow bbox and keep the runs inside the L shape.
    const dPaths = [];
    const minX = x0 + off, maxX = x1 + off, minY = y0 + off, maxY = y1 + off;
    function inL(px, py) {
      const inShadow = px >= minX && px <= maxX && py >= minY && py <= maxY;
      const inBox = px >= x0 && px <= x1 && py >= y0 && py <= y1;
      return inShadow && !inBox;
    }
    // Lines x - y = c, for c spanning the shadow bbox.
    for (let c = minX - maxY; c <= maxX - minY; c += gap) {
      // walk along the line, collect inside runs
      let run = null;
      const tStart = minY - 2, tEnd = maxY + 2;
      for (let t = tStart; t <= tEnd; t += 1) {
        const px = c + t, py = t;
        const inside = inL(px, py);
        if (inside && !run) run = [px, py, px, py];
        else if (inside && run) { run[2] = px; run[3] = py; }
        else if (!inside && run) { dPaths.push(run); run = null; }
      }
      if (run) dPaths.push(run);
    }
    const groups = {};
    for (const [ax, ay, bx, by] of dPaths) {
      if (Math.hypot(bx - ax, by - ay) < 2.5) continue;
      // ragged outer end: shorten the far end by 0-3 px, slight bow
      const k = R() * 3.2, L = Math.hypot(bx - ax, by - ay);
      const ex = bx - (bx - ax) / L * k, ey = by - (by - ay) / L * k;
      const op = (0.42 + R() * 0.26).toFixed(2), w = (1.3 + R() * 0.9).toFixed(1);
      const key = op + '|' + w;
      (groups[key] = groups[key] || []).push(`M${f(ax)} ${f(ay)}Q${f((ax + ex) / 2 + (R() - 0.5) * 0.8)} ${f((ay + ey) / 2)} ${f(ex)} ${f(ey)}`);
    }
    for (const key in groups) {
      const [op, w] = key.split('|');
      g.appendChild(el('path', { d: groups[key].join(''), 'stroke-opacity': op, 'stroke-width': w }));
    }
    return g;
  }

  // Hand-ruled 45 deg hatch tile for silhouette shadows (varied weight and opacity per stroke).
  function hatchTile(id, ink, seed) {
    const T = 60, R = rng(seed), p = el('pattern', { id, width: T, height: T, patternUnits: 'userSpaceOnUse' });
    for (let c = -T; c < T; c += 5) {
      for (const ox of [0, T, -T]) {
        p.appendChild(el('path', {
          d: `M${f(c + ox)} 0L${f(c + ox + T)} ${T}`,
          stroke: ink, fill: 'none', 'stroke-linecap': 'round',
          'stroke-width': (1.3 + R() * 0.9).toFixed(1), 'stroke-opacity': (0.42 + R() * 0.26).toFixed(2),
        }));
      }
    }
    return p;
  }

  window.__risoDress = function (opts) {
    const o = opts || {};
    const pal = Ink.palette(new URLSearchParams(location.search).get('pal') || 'rose');
    const svg = [...document.querySelectorAll('svg.ink-layer-fg')].sort((a, b) => b.querySelectorAll('*').length - a.querySelectorAll('*').length)[0];
    if (!svg) return 'no-svg';
    let defs = svg.querySelector('defs');
    if (!defs) { defs = el('defs', {}); svg.insertBefore(defs, svg.firstChild); }
    const hues = {};
    ['c1', 'c2', 'c3', 'c4'].forEach((k) => { hues[pal[k].toUpperCase()] = k; });
    const made = {};
    function tiles(hex, k) {
      if (made[k]) return made[k];
      const lite = 'rg-' + k + '-lite', dark = 'rg-' + k + '-dark';
      defs.appendChild(grainTile(lite, hex, 11 + k.charCodeAt(1), 60, 0.10, 0.30));
      defs.appendChild(grainTile(dark, mixHex(hex, pal.ink, 0.45), 37 + k.charCodeAt(1), 85, 0.14, 0.34));
      return (made[k] = { lite, dark });
    }
    // Hero number card: the classic riso dot patch, printed stronger (hero-number-target.jpg).
    if (o.heroDots != null) {
      svg.querySelectorAll('path').forEach((e) => {
        if (/-dots3\)$/.test(e.getAttribute('fill') || '')) e.setAttribute('fill-opacity', String(o.heroDots));
      });
    }
    // Pen: re-stroke every engine line with a hand pen ("sketch:hb", "brush:bold", ...) before anything else.
    let pens = 0;
    if (o.pen) { const [fam, vr] = o.pen.split(':'); document.querySelectorAll('svg.ink-layer-fg, svg.ink-layer-orn').forEach((v) => { pens += RisoPens.restroke(v, fam, vr || 'base', pal); }); }
    let mk = 0, grained = 0;
    const all = [...svg.querySelectorAll('path, rect, circle')].filter((e) => !e.closest('[data-pen], [data-riso]'));
    // Countable pip grids (compound paths of many dots): never put texture under them.
    const pips = all.filter((e) => ((e.getAttribute('d') || '').match(/M/g) || []).length > 12).map((e) => e.getBBox());
    const skip = (window.__risoSkipBoxes || []);
    const overlap = (a, b) => {
      const w = Math.min(a.x + a.width, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.height, b.y + b.h) - Math.max(a.y, b.y);
      return w > 0 && h > 0 ? (w * h) / (a.width * a.height) : 0;
    };
    const fills = all.filter((e) => {
      const fl = (e.getAttribute('fill') || '').toUpperCase();
      if (!hues[fl]) return false;
      const bb = e.getBBox();
      if (bb.width < 40 || bb.height < 40) return false;
      if (((e.getAttribute('d') || '').match(/M/g) || []).length > 12) return false;
      if (pips.some((p) => overlap(p, { x: bb.x, y: bb.y, w: bb.width, h: bb.height }) > 0.5)) return false;
      if (skip.some((b) => overlap(bb, b) > 0.5)) return false; // hero patch keeps its classic riso dots
      if (e.closest('[mask]')) return false; // stickers: masked illustrations keep their own drawing
      return true;
    });
    // Asset mode: crayon grain replaces the engine's halftone shade dots on bodies it grains.
    // Dots that spill past a body (the highlighter tag's printed end) stay.
    if (o.mode === 'asset') {
      const bodyBoxes = fills.map((e) => e.getBBox());
      svg.querySelectorAll('[fill*="-sh0)"],[fill*="-sh1)"],[fill*="-sh2)"]').forEach((e) => {
        const b = e.getBBox();
        const inside = bodyBoxes.some((q) => b.x >= q.x - 12 && b.y >= q.y - 12 && b.x + b.width <= q.x + q.width + 12 && b.y + b.height <= q.y + q.height + 12);
        if (inside) e.style.display = 'none';
      });
    }
    for (const e of fills) {
      const hex = e.getAttribute('fill').toUpperCase(), k = hues[hex], t = tiles(hex, k), bb = e.getBBox();
      const shift = o.offset != null ? o.offset : (o.mode === 'asset' ? 0 : 3);
      const tr = `translate(${shift},${shift})`;
      e.setAttribute('transform', (e.getAttribute('transform') || '') + ' ' + tr);
      // Grain layers reuse the fill's own geometry, so they stay inside it.
      const lite = e.cloneNode(false);
      lite.setAttribute('fill', `url(#${t.lite})`);
      // Grain strength follows the fill: pale tints get a pale crayon, strong fills a strong one.
      const fo = parseFloat(e.getAttribute('fill-opacity') || '1');
      const gs = Math.max(0.3, Math.min(1, fo * 2.2));
      lite.setAttribute('fill-opacity', gs.toFixed(2));
      lite.removeAttribute('stroke');
      const dark = e.cloneNode(false);
      dark.setAttribute('fill', `url(#${t.dark})`);
      dark.setAttribute('fill-opacity', gs.toFixed(2));
      dark.removeAttribute('stroke');
      // Far-side ramp from the top-left light.
      const id = 'rgm' + (mk++);
      const lg = el('linearGradient', { id: id + 'g', gradientUnits: 'userSpaceOnUse', x1: f(bb.x), y1: f(bb.y), x2: f(bb.x + bb.width), y2: f(bb.y + bb.height) });
      lg.appendChild(el('stop', { offset: '0.35', 'stop-color': '#fff', 'stop-opacity': '0.15' }));
      lg.appendChild(el('stop', { offset: '1', 'stop-color': '#fff', 'stop-opacity': '1' }));
      const m = el('mask', { id, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 1920, height: 1080 });
      m.appendChild(el('rect', { width: 1920, height: 1080, fill: `url(#${id}g)` }));
      defs.appendChild(lg); defs.appendChild(m);
      dark.setAttribute('mask', `url(#${id})`);
      e.after(lite);
      lite.after(dark);
      grained++;
    }
    // Corner shadows go right before the first fill that sits on the box (above any paper panel), else at the bottom.
    let corners = 0;
    (window.__cornerBoxes || []).forEach((b, i) => {
      if (!b || !(b.w > 0)) return;
      let g;
      if (o.shadow === 'plate') {
        // Locked shadow: riso plate, the same 12 px down-right rule as every other body (riso-pens.js).
        const sh = RisoPens.boxShadow(b, 500 + i, pal);
        const tmp = el('g', {});
        tmp.innerHTML = sh.def;
        defs.appendChild(tmp.firstChild);
        g = el('g', { 'data-riso': 'corner' });
        g.innerHTML = sh.body;
      } else g = cornerShadow(b, 500 + i, pal.ink);
      const anchor = [...svg.querySelectorAll('path, rect')].find((e) => {
        if (e.closest('defs, mask, pattern, clipPath, [data-riso], [data-pen]')) return false;
        if (!e.getAttribute('fill') || e.getAttribute('fill') === 'none' || /^#F4ECDD$/i.test(e.getAttribute('fill'))) return false;
        const bb = e.getBBox();
        return Math.abs(bb.x - b.x) < 8 && Math.abs(bb.y - b.y) < 8;
      });
      if (anchor) anchor.before(g);
      else { const first = defs.nextSibling; svg.insertBefore(g, first); }
      corners++;
    });
    // Asset mode: every outer body casts the same ruled corner shadow, following its own silhouette.
    if (o.mode === 'asset') {
      if (!defs.querySelector('#rs-hatch')) defs.appendChild(hatchTile('rs-hatch', pal.ink, 909));
      // Any filled shape can hold others (a gauge face, a cell body); only outermost bodies cast shadows.
      const holders = all.filter((e) => {
        const fl = e.getAttribute('fill') || '';
        if (!fl || fl === 'none' || fl.startsWith('url(') || e.closest('[mask]')) return false;
        const b = e.getBBox();
        return b.width >= 40 && b.height >= 40 && b.width * b.height < 0.4 * 1920 * 1080;
      }).map((e) => ({ e, b: e.getBBox() }));
      const bodies = fills.map((e) => ({ e, bb: e.getBBox() }))
        .filter((x) => parseFloat(x.e.getAttribute('fill-opacity') || '1') >= 0.06);
      for (const { e, bb } of bodies) {
        const area = bb.width * bb.height;
        const inner = holders.some((h) => h.e !== e && h.b.width * h.b.height > area * 1.3
          && overlap(bb, { x: h.b.x, y: h.b.y, w: h.b.width, h: h.b.height }) > 0.8);
        if (inner) continue; // inner parts (nuclei, gauge wedges, organelles) cast none
        const off = Math.max(7, Math.min(14, 0.04 * Math.min(bb.width, bb.height) + 5));
        const id = 'rsm' + (mk++);
        const m = el('mask', { id, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 1920, height: 1080 });
        const sh = e.cloneNode(false), cut = e.cloneNode(false);
        for (const c of [sh, cut]) { c.removeAttribute('mask'); c.removeAttribute('stroke'); c.setAttribute('fill-opacity', '1'); c.removeAttribute('opacity'); }
        sh.setAttribute('fill', '#fff');
        sh.setAttribute('transform', ((e.getAttribute('transform') || '') + ` translate(${off},${off})`).trim());
        cut.setAttribute('fill', '#000');
        cut.setAttribute('stroke', '#000');
        cut.setAttribute('stroke-width', '3');
        m.appendChild(sh); m.appendChild(cut);
        defs.appendChild(m);
        const g = el('rect', { x: bb.x - 4, y: bb.y - 4, width: bb.width + off + 12, height: bb.height + off + 12, fill: 'url(#rs-hatch)', mask: `url(#${id})`, 'data-riso': 'corner' });
        e.before(g);
        corners++;
      }
    }
    return { grained, corners, pens };
  };
})();
