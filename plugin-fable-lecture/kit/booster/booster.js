/* Fable Lecture booster kit: the page primitives (single-theme, +4px equations locked).
 *
 * Sits on plugin-fable-lecture/kit/kernel/{fable,kit}.js + looks/riso/theme.js + KaTeX / __TEX_CACHE__.
 * Supports both high-level Booster.boot(cfg) and lower-level B.init / B.figure / B.symbols / B.math /
 * B.fill / B.bind / B.spread / B.checkin primitives.
 */
(function (root) {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var F = root.Fable;
  var doc = root.document;
  var docEl = doc.documentElement;

  /* ------------------------------------------------------------------ 1. paper stocks and glow */
  var PAPERS = [
    { id: 'soft-cream', label: 'Soft Cream', night: false, seed: 104, amp: 0.034 },
    { id: 'pitch', label: 'Pitch Black', night: true, seed: 911, amp: 0.030 }
  ];
  var GLOWS = [{ id: 'plate', label: 'Second Plate' }, { id: 'halo', label: 'Optical Halo' }];
  var SRC = {
    day: { theme: 'riso', paper: '#f1ebdd', ink: '#3d2da8', accent: '#ff4f8b' },
    night: { theme: 'riso-night', paper: '#15122e', ink: '#5ccbf2', accent: '#ff4f8b' }
  };
  var grainCache = {};
  var inks = null;

  function paperOf(id) {
    if (id) {
      for (var i = 0; i < PAPERS.length; i++) if (PAPERS[i].id === id) return PAPERS[i];
    }
    return docEl.dataset.theme === 'night' ? PAPERS[1] : PAPERS[0];
  }
  function cssVar(name) { return getComputedStyle(docEl).getPropertyValue(name).trim(); }
  function hex6(c) {
    c = String(c || '').trim().toLowerCase();
    if (/^#[0-9a-f]{3}$/.test(c)) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
    return c;
  }

  function readInks() {
    var p = paperOf(docEl.dataset.paper), s = p.night ? SRC.night : SRC.day, C = F.color;
    var paper = hex6(cssVar('--paper')), ink = hex6(cssVar('--ink')), accent = hex6(cssVar('--accent'));
    var map = {};
    map[s.paper] = paper;
    map[s.ink] = ink;
    map[s.accent] = accent;
    map[C.mix(s.paper, '#000000', 0.029)] = C.mix(paper, '#000000', 0.029);
    map[C.mix(s.ink, s.paper, 0.55)] = C.mix(ink, paper, 0.55);
    inks = { paper: paper, ink: ink, accent: accent, night: p.night, theme: s.theme, map: map };
    return inks;
  }

  function grain(p) {
    if (!grainCache[p.id]) {
      var c = doc.createElement('canvas');
      c.width = 160; c.height = 160;
      var ctx = c.getContext('2d'), img = ctx.createImageData(160, 160), d = img.data, rng = F.rng(p.seed);
      for (var i = 0; i < d.length; i += 4) {
        var n = rng() - 0.5, v = n < 0 ? 0 : 255;
        d[i] = v; d[i + 1] = v; d[i + 2] = v;
        d[i + 3] = Math.round(Math.abs(n) * 2 * p.amp * 255);
      }
      ctx.putImageData(img, 0, 0);
      grainCache[p.id] = 'url("' + c.toDataURL('image/png') + '")';
    }
    return grainCache[p.id];
  }

  function store(key, val) {
    try { if (val === undefined) return root.localStorage.getItem(key); root.localStorage.setItem(key, val); } catch (e) { return null; }
  }
  function stripHeight() {
    var hdr = doc.querySelector('body > header');
    if (hdr && getComputedStyle(hdr).position === 'sticky') {
      var h = hdr.getBoundingClientRect().height;
      if (h > 0) return h;
    }
    var v = parseFloat(cssVar('--strip-h'));
    return isFinite(v) ? v : 0;
  }

  function setPaper(id, keep) {
    var p = paperOf(id);
    docEl.dataset.paper = p.id;
    docEl.dataset.theme = p.night ? 'night' : 'day';
    docEl.style.setProperty('--grain', grain(p));
    readInks();
    Object.keys(B.figs).forEach(function (k) { B.figs[k].redraw(); });
    if (card.open) card.refresh();
    if (keep !== false) store('bk-paper', p.id);
  }
  function setGlow(id, keep) {
    var g = id === 'halo' ? 'halo' : 'plate';
    docEl.dataset.glow = g;
    Object.keys(B.figs).forEach(function (k) { B.figs[k].relight(); });
    if (keep !== false) store('bk-glow', g);
  }

  /* ------------------------------------------------------------------ 2. the figure renderer */
  var stageSeq = 0, figSeq = 0, patched = false;

  function rewriteRefs(el, attr, idMap) {
    var val = el.getAttribute(attr);
    if (!val || val.indexOf('#') < 0) return;
    var next = attr === 'href' || attr === 'xlink:href'
      ? (val.charAt(0) === '#' && idMap[val.slice(1)] ? '#' + idMap[val.slice(1)] : val)
      : val.replace(/url\(#([^)]+)\)/g, function (m, id) { return idMap[id] ? 'url(#' + idMap[id] + ')' : m; });
    if (next !== val) el.setAttribute(attr, next);
  }

  function patchFable() {
    if (patched) return;
    patched = true;
    var origStage = F.stage;
    F.stage = function (opts) {
      opts = Object.assign({}, opts || {});
      if (opts.draft === undefined) opts.draft = true;
      var prefix = opts.prefix || ('s' + (++stageSeq) + '_');
      var S = origStage.call(F, opts), origPush = S.push, origFinish = S.finish, used = {};
      S.push = function (o) {
        var cfg = o ? Object.assign({}, o) : {}, part = cfg.part != null ? String(cfg.part) : null;
        if (cfg.id != null) {
          var gid = prefix + String(cfg.id);
          if (used[gid]) delete cfg.id; else { used[gid] = 1; cfg.id = gid; }
        }
        var g = origPush.call(S, cfg);
        if (part != null) g.setAttribute('data-part', part);
        return g;
      };
      S.part = function (name, fn, o) {
        var prev = S.partName, hk = o && (o.sym || o.tip) ? '~' + (S.hkLayer || 's') + (S.hkN = (S.hkN || 0) + 1) : null;
        S.partName = String(name);
        var g = S.push({ part: hk ? name + ' ' + hk : String(name) });
        if (hk) {
          g.setAttribute('data-hk', hk);
          if (o.sym) g.setAttribute('data-sym', o.sym);
          if (o.tip) g.setAttribute('data-tip', o.tip);
          if (o.hitPad === false) g.setAttribute('data-hit-pad', 'false');
        }
        try { return fn(); } finally { S.pop(); S.partName = prev; }
      };
      S.finish = function () {
        origFinish.call(S);
        var idMap = {}, defs = S.defs.querySelectorAll('[id]'), i;
        for (i = 0; i < defs.length; i++) {
          var old = defs[i].getAttribute('id');
          if (!old || old.indexOf(prefix) === 0) continue;
          idMap[old] = prefix + old;
          defs[i].setAttribute('id', prefix + old);
        }
        if (Object.keys(idMap).length) {
          var all = S.svg.querySelectorAll('*'), attrs = ['clip-path', 'fill', 'stroke', 'mask', 'href', 'xlink:href', 'style'];
          for (i = 0; i < all.length; i++) for (var a = 0; a < attrs.length; a++) rewriteRefs(all[i], attrs[a], idMap);
        }
      };
      return S;
    };
  }

  function reink(svg) {
    var map = inks.map, nodes = svg.querySelectorAll('[fill],[stroke]'), i, v, m;
    for (i = 0; i < nodes.length; i++) {
      v = nodes[i].getAttribute('fill');
      if (v && (m = map[v.toLowerCase()])) nodes[i].setAttribute('fill', m);
      v = nodes[i].getAttribute('stroke');
      if (v && (m = map[v.toLowerCase()])) nodes[i].setAttribute('stroke', m);
    }
    var divs = svg.querySelectorAll('foreignObject > div');
    for (i = 0; i < divs.length; i++) {
      v = divs[i].getAttribute('style') || '';
      divs[i].setAttribute('style', v.replace(/color:\s*(#[0-9a-fA-F]{6})/, function (all, h) { return 'color:' + (map[h.toLowerCase()] || h); }));
    }
  }

  function sameAttrs(a, b) {
    if (a.attributes.length !== b.attributes.length) return false;
    for (var i = 0; i < a.attributes.length; i++) if (b.getAttribute(a.attributes[i].name) !== a.attributes[i].value) return false;
    return true;
  }
  function morph(a, b) {
    if (a.isEqualNode(b)) return a;
    if (a.nodeType !== 1 || a.nodeName !== b.nodeName || !sameAttrs(a, b) || a.nodeName === 'text' || a.nodeName === 'foreignObject') {
      a.parentNode.replaceChild(b, a);
      return b;
    }
    var ka = Array.prototype.slice.call(a.childNodes), kb = Array.prototype.slice.call(b.childNodes), n = Math.min(ka.length, kb.length), i;
    for (i = 0; i < n; i++) morph(ka[i], kb[i]);
    for (i = n; i < ka.length; i++) a.removeChild(ka[i]);
    for (i = n; i < kb.length; i++) a.appendChild(kb[i]);
    return a;
  }

  function hasToken(val, t) { return !!val && (val === t || val.split(/\s+/).indexOf(t) >= 0); }

  function addHits(scope, viewW) {
    var vw = viewW || 1000, floorU = Math.round(24 * (vw / 560));
    var padStroke = Math.round(floorU * 0.7), padFill = Math.round(floorU * 0.45);
    var groups = scope.querySelectorAll('[data-hk]'), i, j;
    for (i = 0; i < groups.length; i++) {
      var g = groups[i];
      if (g.getAttribute('data-hit-pad') === 'false') continue;
      var shapes = g.querySelectorAll('path,circle,rect,line,polygon,ellipse'), box = null;
      for (j = 0; j < shapes.length; j++) {
        var el = shapes[j];
        if (el.classList && el.classList.contains('bk-hit')) continue;
        if (el.closest('[data-hk]') !== g || el.closest('foreignObject')) continue;
        var fill = el.getAttribute('fill'), filled = !!fill && fill !== 'none' && fill !== 'transparent';
        var ownSW = parseFloat(el.getAttribute('stroke-width')) || 0;
        var c = el.cloneNode(false);
        c.removeAttribute('id'); c.removeAttribute('style'); c.removeAttribute('opacity');
        c.setAttribute('class', 'bk-hit');
        c.setAttribute('fill', 'none');
        c.setAttribute('stroke', '#000');
        c.setAttribute('stroke-width', String(filled ? Math.max(ownSW + 12, padFill) : Math.max(ownSW + 20, padStroke)));
        c.setAttribute('stroke-linejoin', 'round');
        if (!filled) c.setAttribute('stroke-linecap', 'round');
        c.setAttribute('visibility', 'hidden');
        c.setAttribute('pointer-events', filled ? 'all' : 'stroke');
        if (!box) { box = doc.createElementNS(NS, 'g'); box.setAttribute('class', 'bk-hits'); }
        box.appendChild(c);
      }
      if (box) g.insertBefore(box, g.firstChild);
    }
  }

  function padTinyHits(scope, viewW, viewH, svgRoot) {
    if (!scope || !scope.isConnected) return;
    var svg = svgRoot || (scope.nodeName === 'svg' ? scope : scope.ownerSVGElement);
    if (!svg) return;
    viewW = viewW || 1000; viewH = viewH || 760;
    var baseFloor = Math.round(24 * (viewW / 560)), rw = 0;
    try { rw = svg.getBoundingClientRect().width; } catch (e) {}
    var effFloor = rw > 60 ? Math.min(Math.round(viewW * 0.25), Math.max(baseFloor, Math.ceil(24.5 * (viewW / rw)))) : baseFloor;

    var oldPads = scope.querySelectorAll('.bk-hit-pad'), i;
    for (i = 0; i < oldPads.length; i++) oldPads[i].parentNode.removeChild(oldPads[i]);

    var groups = scope.querySelectorAll('[data-hk]'), jobs = [], svgCtm = null;
    try { svgCtm = svg.getScreenCTM(); } catch (e) {}

    for (i = 0; i < groups.length; i++) {
      var g = groups[i];
      if (g.getAttribute('data-hit-pad') === 'false') continue;
      var box = null, ch = g.children;
      for (var c = 0; c < ch.length; c++) if (ch[c].classList && ch[c].classList.contains('bk-hits')) { box = ch[c]; break; }
      var measureEl = box;
      if (!measureEl) {
        var txt = g.querySelector('text,foreignObject');
        if (txt && txt.closest('[data-hk]') === g) measureEl = g;
      }
      if (!measureEl) continue;
      var bb;
      try { bb = measureEl.getBBox(); } catch (e) { continue; }
      if (!bb || !isFinite(bb.width) || !isFinite(bb.height)) continue;
      var sc = 1;
      try {
        var gm = measureEl.getScreenCTM();
        if (gm && svgCtm && svgCtm.a) {
          var ds = Math.hypot(gm.a, gm.b) / Math.hypot(svgCtm.a, svgCtm.b);
          if (ds > 1e-4) sc = ds;
        }
      } catch (e) {}
      var lf = effFloor / sc;
      if (bb.width < lf || bb.height < lf) jobs.push({ g: g, box: box, bb: bb, lf: lf, clamp: Math.abs(sc - 1) < 0.02 });
    }

    for (i = 0; i < jobs.length; i++) {
      var j = jobs[i], tg = j.g, tbb = j.bb, tlf = j.lf, tbox = j.box;
      var pw = Math.max(tbb.width, tlf), ph = Math.max(tbb.height, tlf);
      var px = tbb.x + tbb.width / 2 - pw / 2, py = tbb.y + tbb.height / 2 - ph / 2;
      if (j.clamp) {
        px = Math.max(0, Math.min(viewW - pw, px));
        py = Math.max(0, Math.min(viewH - ph, py));
      }
      if (!tbox) {
        tbox = doc.createElementNS(NS, 'g');
        tbox.setAttribute('class', 'bk-hits');
        tg.insertBefore(tbox, tg.firstChild);
      }
      var pad = doc.createElementNS(NS, 'rect');
      pad.setAttribute('class', 'bk-hit bk-hit-pad');
      pad.setAttribute('x', px.toFixed(1));
      pad.setAttribute('y', py.toFixed(1));
      pad.setAttribute('width', pw.toFixed(1));
      pad.setAttribute('height', ph.toFixed(1));
      pad.setAttribute('fill', 'transparent');
      pad.setAttribute('stroke', 'none');
      pad.setAttribute('visibility', 'hidden');
      pad.setAttribute('pointer-events', 'all');
      tbox.insertBefore(pad, tbox.firstChild);
    }
  }

  /* ------------------------------------------------------------------ 3. the light */
  var HALO = [{ r: 7.5, o: 0.2 }, { r: 2.4, o: 0.66 }];
  var HALO_ON_PINK = 0.5;
  var PLATE = { dx: 5, dy: 4, o: 0.92 };

  function clearLight(fig) {
    var svg = fig.svg, cue = svg.querySelector('g.bk-cue'), i;
    if (cue) { while (cue.firstChild) cue.removeChild(cue.firstChild); cue.removeAttribute('mask'); }
    var old = svg.querySelector('mask.bk-mask');
    if (old) old.parentNode.removeChild(old);
    var parts = svg.querySelectorAll('[data-dim],[data-lit]');
    for (i = 0; i < parts.length; i++) { parts[i].removeAttribute('data-dim'); parts[i].removeAttribute('data-lit'); }
    svg.removeAttribute('data-focus');
  }

  function applyLight(fig) {
    clearLight(fig);
    var part = fig.lit(), svg = fig.svg, i, j, el;
    if (!part) { syncRows(fig.id, []); return; }
    var parts = svg.querySelectorAll('[data-part]'), litNodes = [];
    for (i = 0; i < parts.length; i++) if (hasToken(parts[i].getAttribute('data-part'), part)) { parts[i].setAttribute('data-lit', 'true'); litNodes.push(parts[i]); }
    syncRows(fig.id, part.charAt(0) === '~' && litNodes.length ? litNodes[0].getAttribute('data-part').split(/\s+/) : [part]);
    if (!litNodes.length) return;
    svg.setAttribute('data-focus', part);
    for (i = 0; i < parts.length; i++) {
      el = parts[i];
      if (el.getAttribute('data-lit') === 'true' || el.querySelector('[data-lit="true"]')) continue;
      var inside = false;
      for (j = 0; j < litNodes.length; j++) if (litNodes[j].contains(el)) { inside = true; break; }
      if (!inside) el.setAttribute('data-dim', 'true');
    }

    var cue = svg.querySelector('g.bk-cue');
    if (!cue) return;
    var shapes = [];
    for (i = 0; i < litNodes.length; i++) {
      var found = litNodes[i].querySelectorAll('path:not(.bk-hit),circle:not(.bk-hit),rect:not(.bk-hit),line:not(.bk-hit),polygon:not(.bk-hit),ellipse:not(.bk-hit)');
      for (j = 0; j < found.length; j++) if (!found[j].closest('foreignObject')) shapes.push(found[j]);
    }
    if (!shapes.length) return;

    var mode = docEl.dataset.glow === 'halo' ? 'halo' : 'plate';
    var maskId = fig.prefix + 'lit';
    var mask = doc.createElementNS(NS, 'mask');
    mask.setAttribute('class', 'bk-mask');
    mask.setAttribute('id', maskId);
    mask.setAttribute('maskUnits', 'userSpaceOnUse');
    mask.setAttribute('x', '0'); mask.setAttribute('y', '0');
    mask.setAttribute('width', String(fig.w)); mask.setAttribute('height', String(fig.h));
    var white = doc.createElementNS(NS, 'rect');
    white.setAttribute('width', String(fig.w)); white.setAttribute('height', String(fig.h)); white.setAttribute('fill', '#fff');
    mask.appendChild(white);

    function copy(src, fill, stroke, sw, opacity) {
      var c = src.cloneNode(false);
      c.removeAttribute('id'); c.removeAttribute('opacity'); c.removeAttribute('style'); c.removeAttribute('class');
      c.setAttribute('fill', fill || 'none');
      if (stroke) { c.setAttribute('stroke', stroke); c.setAttribute('stroke-width', String(sw)); c.setAttribute('stroke-linejoin', 'round'); c.setAttribute('stroke-linecap', 'round'); }
      else c.removeAttribute('stroke');
      if (opacity != null) c.setAttribute('opacity', String(opacity));
      return c;
    }

    var layers = mode === 'halo' ? HALO.map(function () { return doc.createDocumentFragment(); }) : [doc.createDocumentFragment()];
    for (i = 0; i < shapes.length; i++) {
      el = shapes[i];
      var fill = (el.getAttribute('fill') || '').toLowerCase(), stroke = (el.getAttribute('stroke') || '').toLowerCase();
      var hasFill = fill && fill !== 'none', hasStroke = stroke && stroke !== 'none';
      if (!hasFill && !hasStroke) continue;
      var sw = hasStroke ? (parseFloat(el.getAttribute('stroke-width')) || 1) : 0;
      var own = hasFill ? fill : stroke;
      var other = own === inks.accent ? inks.ink : inks.accent;
      mask.appendChild(copy(el, hasFill ? '#000' : null, '#000', sw + 1.2, null));
      if (mode === 'halo') {
        var k = own === inks.accent && !inks.night ? HALO_ON_PINK : 1;
        for (j = 0; j < HALO.length; j++) layers[j].appendChild(copy(el, null, other, sw + 2 * HALO[j].r, HALO[j].o * k));
      } else {
        layers[0].appendChild(copy(el, hasFill ? other : null, hasStroke ? other : null, sw, PLATE.o));
      }
    }
    svg.querySelector('defs').appendChild(mask);
    cue.setAttribute('mask', 'url(#' + maskId + ')');
    for (i = 0; i < layers.length; i++) {
      var g = doc.createElementNS(NS, 'g');
      g.setAttribute('class', 'bk-mark');
      if (mode === 'plate') g.setAttribute('transform', 'translate(' + PLATE.dx + ' ' + PLATE.dy + ')');
      g.appendChild(layers[i]);
      cue.appendChild(g);
    }
  }

  function dot(S, x, y, r, o) {
    o = o || {};
    var c = S.col(o.color || 'a2');
    return S.raw('<circle cx="' + (+x).toFixed(1) + '" cy="' + (+y).toFixed(1) + '" r="' + r + '" fill="' + c + '"/>', { blend: inks.night ? 'screen' : 'multiply' });
  }

  function syncRows(figId, tokens) {
    var rows = doc.querySelectorAll('[data-row-of]');
    for (var i = 0; i < rows.length; i++) {
      var own = rows[i].getAttribute('data-part'), hit = false;
      for (var j = 0; j < tokens.length && !hit; j++) hit = hasToken(own, tokens[j]);
      if (hit) { rows[i].setAttribute('data-lit', 'true'); rows[i].setAttribute('data-lit-by', figId); }
      else if (rows[i].getAttribute('data-lit-by') === figId) { rows[i].removeAttribute('data-lit'); rows[i].removeAttribute('data-lit-by'); }
    }
  }

  var orbiting = false, suppressClickUntil = 0;
  function clampPitch(v) { return Math.max(-80, Math.min(80, +v || 0)); }
  function shortAng(from, to) { return ((to - from) % 360 + 540) % 360 - 180; }

  function figure(host, opts) {
    patchFable();
    if (!inks) readInks();
    host = typeof host === 'string' ? doc.querySelector(host) : host;
    if (!host) throw new Error('Booster.figure: host not found');
    var seq = ++figSeq, id = opts.id || ('fig' + seq), prefix = 'bk' + seq + '_', w = opts.w || 1000, h = opts.h || 760;
    var state = Object.assign({}, opts.state || {}), standing = null, passing = null;
    var camCfg = opts.cam3d ? (opts.cam3d === true ? {} : opts.cam3d) : null;
    var camState = camCfg ? {
      yaw: camCfg.yaw != null ? +camCfg.yaw : -34,
      pitch: clampPitch(camCfg.pitch != null ? camCfg.pitch : 24),
      roll: camCfg.roll != null ? +camCfg.roll : 0,
      cx: camCfg.cx != null ? +camCfg.cx : w / 2,
      cy: camCfg.cy != null ? +camCfg.cy : h / 2,
      k: camCfg.k != null ? +camCfg.k : 180,
      persp: camCfg.persp != null ? +camCfg.persp : 0
    } : null;
    var camHome = camState ? { yaw: camState.yaw, pitch: camState.pitch, roll: camState.roll } : null;
    var camSens = camCfg && camCfg.sens ? +camCfg.sens : 0.45;
    var camPresets = camCfg && Array.isArray(camCfg.presets) ? camCfg.presets : null;
    var camBtns = [], camAnimRaf = 0;

    var wrap = doc.createElement('div');
    wrap.className = 'bk-fig';
    wrap.setAttribute('data-fig-id', id);
    if (camState) {
      wrap.setAttribute('data-cam3d', 'true');
      wrap.setAttribute('tabindex', '0');
      wrap.setAttribute('aria-label', (opts.aria || '3D figure') + '. Drag to orbit, arrow keys rotate, R resets.');
    }
    host.innerHTML = '';
    host.appendChild(wrap);

    function render(liveOnly) {
      var T = F.themes[inks.theme] || F.themes.riso, pw = F.W, ph = F.H, S;
      var X = { L: F.riso, K: F.kit, G: F.geo, C: F.color, B: F.bio, w: w, h: h, night: inks.night };
      if (camState) X.cam = F.geo.cam3d(camState);
      F.W = w; F.H = h;
      try {
        S = F.stage({ theme: T, seed: opts.seed || 1, draft: true, prefix: prefix });
        if (!liveOnly) { S.hkLayer = 's'; S.hkN = 0; S.push({ cls: 'bk-still' }); opts.draw(S, state, X); S.pop(); }
        if (opts.live) { S.hkLayer = 'l'; S.hkN = 0; S.push({ cls: 'bk-live' }); opts.live(S, state, X); S.pop(); }
        S.finish();
        addHits(S.svg, w);
      } finally { F.W = pw; F.H = ph; }
      if (liveOnly) { reink(S.svg); return S.svg.querySelector('g.bk-live'); }
      S.svg.removeAttribute('width'); S.svg.removeAttribute('height');
      S.svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      S.svg.setAttribute('role', 'img');
      if (opts.aria) S.svg.setAttribute('aria-label', opts.aria);
      reink(S.svg);
      var cue = doc.createElementNS(NS, 'g');
      cue.setAttribute('class', 'bk-cue');
      cue.setAttribute('pointer-events', 'none');
      S.svg.appendChild(cue);
      return S.svg;
    }

    var cur = render();
    wrap.appendChild(cur);
    padTinyHits(cur, w, h, cur);
    var livePadTimer = 0;

    var fig = {
      id: id, el: wrap, w: w, h: h, prefix: prefix, state: state,
      get svg() { return cur; },
      lit: function () { return passing || standing; },
      redraw: function () {
        clearTimeout(livePadTimer);
        livePadTimer = 0;
        clearLight(fig);
        cur = morph(cur, render());
        padTinyHits(cur, w, h, cur);
        if (fig.lit()) applyLight(fig);
        return fig;
      },
      update: function (patch) {
        if (typeof patch === 'function') patch(state); else if (patch) Object.assign(state, patch);
        if (!opts.live) return fig.redraw();
        var lit = fig.lit();
        if (lit) clearLight(fig);
        var liveG = cur.querySelector('g.bk-live');
        morph(liveG, render(true));
        clearTimeout(livePadTimer);
        livePadTimer = setTimeout(function () {
          livePadTimer = 0;
          var lg = cur && cur.querySelector('g.bk-live');
          if (lg && cur.isConnected) padTinyHits(lg, w, h, cur);
        }, 50);
        if (lit) applyLight(fig);
        return fig;
      },
      relight: function () { applyLight(fig); return fig; },
      light: function (part) { standing = part || null; applyLight(fig); return fig; },
      hover: function (part) { passing = part || null; applyLight(fig); return fig; }
    };

    if (camState) {
      function syncCamBar() {
        if (!camBtns.length) return;
        for (var i = 0; i < camBtns.length; i++) {
          var b = camBtns[i], p = b._preset;
          if (b._quiet) continue;
          var hit = Math.abs(shortAng(camState.yaw, p.yaw)) < 0.8 &&
            Math.abs(camState.pitch - p.pitch) < 0.8 &&
            Math.abs(shortAng(camState.roll, p.roll)) < 0.8;
          b.setAttribute('aria-pressed', hit ? 'true' : 'false');
        }
      }
      function setView(v, animate) {
        var target = v, anim = animate;
        if (typeof v === 'number') {
          target = { yaw: v, pitch: arguments[1], roll: arguments[2] };
          anim = arguments[3];
        }
        target = target || {};
        var ty = target.yaw != null ? +target.yaw : camState.yaw;
        var tp = target.pitch != null ? clampPitch(target.pitch) : camState.pitch;
        var tr = target.roll != null ? +target.roll : camState.roll;
        if (camAnimRaf) { cancelAnimationFrame(camAnimRaf); camAnimRaf = 0; }
        var reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!anim || reduce) {
          camState.yaw = ty; camState.pitch = tp; camState.roll = tr;
          fig.redraw();
          syncCamBar();
          return fig;
        }
        var sy = camState.yaw, sp = camState.pitch, sr = camState.roll;
        var dy = shortAng(sy, ty), dp = tp - sp, dr = shortAng(sr, tr);
        var t0 = performance.now(), dur = 320;
        camState.yaw = ty; camState.pitch = tp; camState.roll = tr; syncCamBar();
        camState.yaw = sy; camState.pitch = sp; camState.roll = sr;
        function step(now) {
          var u = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - u, 3);
          camState.yaw = sy + dy * e;
          camState.pitch = sp + dp * e;
          camState.roll = sr + dr * e;
          fig.redraw();
          if (u < 1) camAnimRaf = requestAnimationFrame(step);
          else { camAnimRaf = 0; camState.yaw = ty; camState.pitch = tp; camState.roll = tr; fig.redraw(); syncCamBar(); }
        }
        camAnimRaf = requestAnimationFrame(step);
        return fig;
      }
      fig.setView = setView;
      fig.cam = function () { return { yaw: camState.yaw, pitch: camState.pitch, roll: camState.roll }; };

      var orb = null, orbRaf = 0;
      wrap.addEventListener('pointerdown', function (e) {
        if (e.button !== 0 || (e.target.closest && e.target.closest('.bk-cam-bar'))) return;
        if (camAnimRaf) { cancelAnimationFrame(camAnimRaf); camAnimRaf = 0; }
        orb = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, yaw0: camState.yaw, pitch0: camState.pitch, moved: false };
        try { wrap.setPointerCapture(e.pointerId); } catch (err) {}
      });
      wrap.addEventListener('pointermove', function (e) {
        if (!orb || e.pointerId !== orb.id) return;
        orb.x = e.clientX; orb.y = e.clientY;
        if (!orb.moved && Math.hypot(orb.x - orb.x0, orb.y - orb.y0) < 3) return;
        if (!orb.moved) {
          orb.moved = true;
          orbiting = true;
          wrap.setAttribute('data-orbiting', 'true');
          docEl.classList.add('bk-orbiting');
          clearTimeout(card.timer); card.want = null;
          if (card.open && !card.pinned) card.hide(false);
        }
        if (orbRaf) return;
        orbRaf = requestAnimationFrame(function () {
          orbRaf = 0;
          if (!orb || !orb.moved) return;
          camState.yaw = orb.yaw0 + (orb.x - orb.x0) * camSens;
          camState.pitch = clampPitch(orb.pitch0 + (orb.y - orb.y0) * camSens);
          fig.redraw();
          syncCamBar();
        });
      });
      function endOrbit(e) {
        if (!orb || (e && e.pointerId !== orb.id)) return;
        var moved = orb.moved;
        orb = null;
        if (orbRaf) { cancelAnimationFrame(orbRaf); orbRaf = 0; }
        if (moved) {
          orbiting = false;
          suppressClickUntil = Date.now() + 80;
          wrap.removeAttribute('data-orbiting');
          docEl.classList.remove('bk-orbiting');
          syncCamBar();
        }
      }
      wrap.addEventListener('pointerup', endOrbit);
      wrap.addEventListener('pointercancel', endOrbit);
      wrap.addEventListener('lostpointercapture', endOrbit);
      wrap.addEventListener('keydown', function (e) {
        if (e.target !== wrap) return;
        if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); setView({ yaw: camState.yaw - 10 }); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); setView({ yaw: camState.yaw + 10 }); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); setView({ pitch: clampPitch(camState.pitch - 10) }); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); setView({ pitch: clampPitch(camState.pitch + 10) }); }
        else if (e.key === 'Home' || e.key === 'r' || e.key === 'R') { e.preventDefault(); e.stopPropagation(); setView(camHome, true); }
      });

      if (camPresets && camPresets.length) {
        var bar = doc.createElement('div');
        bar.className = 'bk-cam-bar';
        bar.setAttribute('role', 'group');
        bar.setAttribute('aria-label', 'Camera views');
        var hint = doc.createElement('span');
        hint.className = 'bk-cam-hint';
        hint.textContent = camCfg.hint || 'Drag to orbit';
        bar.appendChild(hint);
        camPresets.forEach(function (p) {
          var btn = doc.createElement('button');
          btn.type = 'button';
          var isQuiet = !!p.quiet || String(p.label || '').toLowerCase() === 'reset';
          btn.className = 'bk-pill' + (isQuiet ? ' quiet' : '');
          btn.textContent = p.label;
          var target = {
            yaw: p.yaw != null ? +p.yaw : camHome.yaw,
            pitch: p.pitch != null ? clampPitch(p.pitch) : camHome.pitch,
            roll: p.roll != null ? +p.roll : camHome.roll
          };
          btn._preset = target;
          btn._quiet = isQuiet;
          if (!isQuiet) btn.setAttribute('aria-pressed', 'false');
          btn.addEventListener('click', function () { setView(target, true); });
          bar.appendChild(btn);
          camBtns.push(btn);
        });
        wrap.appendChild(bar);
        syncCamBar();
      }
    }

    B.figs[id] = fig;
    return fig;
  }

  /* ------------------------------------------------------------------ 4. maths */
  var MACROS = {
    '\\sym': '\\htmlData{sym=#1}{#2}',
    '\\s': function (ctx) {
      var arg = ctx.consumeArgs(1)[0], id = '';
      for (var i = arg.length - 1; i >= 0; i--) id += arg[i].text;
      return registry[id] ? '\\htmlData{sym=' + id + '}{' + (registry[id].tex || id) + '}' : id;
    },
    '\\yh': '\\hat{y}',
    '\\yc': '\\tilde{y}',
    '\\yhc': '\\tilde{\\hat{y}}',
    '\\norm': '\\lVert #1 \\rVert_2',
    '\\MSE': '\\mathrm{MSE}'
  };
  function escHtml(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]); });
  }
  function macros(extra) {
    if (extra && typeof extra === 'object') Object.assign(MACROS, extra);
    return MACROS;
  }
  function tex(src, display) {
    var key = 'B:' + (display ? 'D:' : 'I:') + src;
    var cache = root.__TEX_CACHE__;
    if (cache && Object.prototype.hasOwnProperty.call(cache, key)) return cache[key];
    var out;
    if (root.katex && typeof root.katex.renderToString === 'function') {
      B._inTex = true;
      try {
        out = root.katex.renderToString(src, { displayMode: !!display, throwOnError: false, output: 'html', trust: true, strict: 'ignore', macros: Object.assign({}, MACROS) });
      } finally { B._inTex = false; }
      if (root.__TEX_REC__) root.__TEX_REC__[key] = out;
      return out;
    }
    return '<span class="tex-fallback">' + escHtml(src) + '</span>';
  }
  function math(scope) {
    if (!root.katex && !root.__TEX_CACHE__) return;
    scope = scope || doc.body;
    var explicit = scope.querySelectorAll('[data-tex]'), i;
    for (i = 0; i < explicit.length; i++) explicit[i].innerHTML = tex(explicit[i].getAttribute('data-tex') || '', explicit[i].getAttribute('data-display') === 'true');
    var skip = { SCRIPT: 1, STYLE: 1, CODE: 1, PRE: 1, TEXTAREA: 1, INPUT: 1, svg: 1 };
    var walker = doc.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        if (!node.nodeValue || node.nodeValue.indexOf('$') < 0) return NodeFilter.FILTER_REJECT;
        for (var p = node.parentElement; p; p = p.parentElement) {
          if (skip[p.tagName] || p.classList.contains('katex') || p.hasAttribute('data-no-math') || p.hasAttribute('data-tex')) return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var nodes = [], cur;
    while ((cur = walker.nextNode())) nodes.push(cur);
    var re = /\$\$([\s\S]+?)\$\$|\$([^\n$]+?)\$/g;
    nodes.forEach(function (tn) {
      var txt = tn.nodeValue, last = 0, m, frag = null;
      re.lastIndex = 0;
      while ((m = re.exec(txt)) !== null) {
        var disp = m[1] != null, src = disp ? m[1] : m[2];
        if (!src.trim()) continue;
        if (!frag) frag = doc.createDocumentFragment();
        if (m.index > last) frag.appendChild(doc.createTextNode(txt.slice(last, m.index)));
        var span = doc.createElement('span');
        span.className = disp ? 'bk-math-d' : 'bk-math';
        span.innerHTML = tex(src, disp);
        frag.appendChild(span);
        last = m.index + m[0].length;
      }
      if (frag) {
        if (last < txt.length) frag.appendChild(doc.createTextNode(txt.slice(last)));
        tn.parentNode.replaceChild(frag, tn);
      }
    });
    fitSoon();
  }

  var KEY_RE = /@([A-Z][A-Z0-9_]*)@/g;
  function fill(map, scope) {
    var nodes = (scope || doc).querySelectorAll('[data-n]');
    for (var i = 0; i < nodes.length; i++) { var k = nodes[i].getAttribute('data-n'); if (map[k] != null) nodes[i].textContent = map[k]; }
  }
  function fillTex(map, scope) {
    if (typeof map === 'string') {
      var dict = scope || {};
      return map.indexOf('@') < 0 ? map : map.replace(KEY_RE, function (m, k) { return dict[k] != null ? String(dict[k]) : m; });
    }
    map = map || {};
    scope = scope || doc.body;
    function rep(s) {
      return !s || s.indexOf('@') < 0 ? s : s.replace(KEY_RE, function (m, k) { return map[k] != null ? String(map[k]) : m; });
    }
    var attrNames = ['data-tex', 'data-short', 'data-tip', 'data-ink'], i, a;
    var withAttrs = scope.querySelectorAll ? Array.prototype.slice.call(scope.querySelectorAll('[data-tex],[data-short],[data-tip],[data-ink]')) : [];
    if (scope.hasAttribute && (scope.hasAttribute('data-tex') || scope.hasAttribute('data-short') || scope.hasAttribute('data-tip') || scope.hasAttribute('data-ink'))) withAttrs.unshift(scope);
    for (i = 0; i < withAttrs.length; i++) {
      for (a = 0; a < attrNames.length; a++) {
        var val = withAttrs[i].getAttribute(attrNames[a]);
        if (val && val.indexOf('@') >= 0) withAttrs[i].setAttribute(attrNames[a], rep(val));
      }
    }
    var skip = { SCRIPT: 1, STYLE: 1, CODE: 1, PRE: 1, TEXTAREA: 1, INPUT: 1, svg: 1 };
    var walker = doc.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        if (!node.nodeValue || node.nodeValue.indexOf('@') < 0) return NodeFilter.FILTER_REJECT;
        for (var p = node.parentElement; p; p = p.parentElement) {
          if (skip[p.tagName] || p.classList.contains('katex') || p.hasAttribute('data-no-fill')) return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var textNodes = [], cur;
    while ((cur = walker.nextNode())) textNodes.push(cur);
    for (i = 0; i < textNodes.length; i++) {
      var next = rep(textNodes[i].nodeValue);
      if (next !== textNodes[i].nodeValue) {
        textNodes[i].nodeValue = next;
        var ovp = textNodes[i].parentElement && textNodes[i].parentElement.closest ? textNodes[i].parentElement.closest('.ovp[data-ink]') : null;
        if (ovp) ovp.setAttribute('data-ink', ovp.textContent);
      }
    }
    fill(map, scope);
  }
  function fmt(v, d) {
    if (v == null || !isFinite(+v)) return '—';
    var s = (+v).toFixed(d == null ? 2 : d);
    if (/^-0(?:\.0+)?$/.test(s)) s = s.slice(1);
    return s.replace('-', '−');
  }

  /* ------------------------------------------------------------------ 5. the hover card */
  var registry = {};
  var card = { el: null, open: null, sym: null, loc: null, fig: null, pinned: false, timer: 0, want: null, pt: null };
  var BIG = 150;

  function buildCard() {
    if (doc.getElementById('bk-card')) { card.el = doc.getElementById('bk-card'); return; }
    var el = doc.createElement('div');
    el.className = 'bk-card';
    el.id = 'bk-card';
    el.setAttribute('role', 'tooltip');
    el.hidden = true;
    el.innerHTML = '<div class="bk-card-head"><span class="bk-card-sym"></span><span class="bk-card-name"></span></div>' +
      '<div class="bk-card-val"><span class="bk-card-num"></span><span class="bk-card-chip"></span></div>' +
      '<div class="bk-card-role"></div><div class="bk-card-foot"></div><i class="bk-card-caret" aria-hidden="true"></i>';
    doc.body.appendChild(el);
    card.el = el;
    card.q = {};
    ['sym', 'name', 'val', 'num', 'chip', 'role', 'foot'].forEach(function (k) { card.q[k] = el.querySelector('.bk-card-' + k); });
  }
  function figOf(entry) {
    var id = typeof entry.fig === 'function' ? entry.fig() : entry.fig;
    return id ? B.figs[id] : null;
  }
  function figOfNode(el) {
    var w = el.closest ? el.closest('.bk-fig') : null;
    return w ? B.figs[w.getAttribute('data-fig-id')] || null : null;
  }
  function cardValue(entry) {
    var v = typeof entry.value === 'function' ? entry.value() : entry.value;
    if (v == null) return { text: '', chip: '', small: false };
    return typeof v === 'object' ? { text: v.text || '', chip: v.chip || '', small: !!v.small } : { text: String(v), chip: '', small: false };
  }
  function parseTip(str) {
    if (!str) return null;
    var p = String(str).split('|');
    return p.length > 2 ? { name: p[0], value: p[1], role: p.slice(2).join('|') } : { name: p[0], value: '', role: p.slice(1).join('|') || '' };
  }
  function cardContent(node) {
    var id = node.getAttribute('data-sym'), e = id ? registry[id] : null, v, t;
    if (e) { v = cardValue(e); return { tex: e.tex || id, name: e.name || '', text: v.text, chip: v.chip, small: v.small, role: e.role || '', foot: e.foot || '' }; }
    t = parseTip(node.getAttribute('data-tip'));
    return t ? { tex: '', name: t.name, text: t.value, chip: '', small: true, role: t.role, foot: '' } : null;
  }
  function rich(el, str) {
    str = str || '';
    if (el._src === str) return;
    el._src = str;
    if (str.indexOf('$') < 0) { el.textContent = str; return; }
    el.textContent = '';
    str.split(/\$([^$]+)\$/).forEach(function (t, i) {
      if (!t) return;
      if (i % 2) { var m = doc.createElement('span'); m.innerHTML = tex(t, false); el.appendChild(m); }
      else el.appendChild(doc.createTextNode(t));
    });
  }
  function placeCard(target) {
    var el = card.el, r = target.getBoundingClientRect(), cw = el.offsetWidth, ch = el.offsetHeight, vw = docEl.clientWidth;
    if (card.loc && card.pt && (r.width > BIG || r.height > BIG)) r = { left: card.pt.x - 9, right: card.pt.x + 9, top: card.pt.y - 11, bottom: card.pt.y + 11, width: 18 };
    var stripH = stripHeight();
    var left = Math.max(12, Math.min(vw - cw - 12, r.left + r.width / 2 - cw / 2));
    var above = r.top - ch - 15 >= stripH + 8;
    var top = above ? r.top - ch - 15 : r.bottom + 18;
    el.dataset.side = above ? 'above' : 'below';
    el.style.left = Math.round(left + root.scrollX) + 'px';
    el.style.top = Math.round(top + root.scrollY) + 'px';
    el.style.setProperty('--caret-x', Math.round(Math.max(18, Math.min(cw - 18, r.left + r.width / 2 - left))) + 'px');
  }
  card.node = function () {
    if (!card.open) return null;
    return card.loc ? card.loc.fig.svg.querySelector('[data-hk="' + card.loc.hk + '"]') : card.open;
  };
  card.refresh = function () {
    if (!card.open) return;
    var node = card.node(), c = node ? cardContent(node) : null, q = card.q;
    if (!c) { card.hide(true); return; }
    if (q.sym._src !== c.tex) { q.sym._src = c.tex; q.sym.innerHTML = c.tex ? tex(c.tex, false) : ''; }
    q.sym.hidden = !c.tex;
    rich(q.name, c.name);
    rich(q.num, c.text);
    q.num.classList.toggle('is-small', c.small);
    rich(q.chip, c.chip);
    q.chip.hidden = !c.chip;
    q.val.hidden = !c.text && !c.chip;
    rich(q.role, c.role);
    q.role.hidden = !c.role;
    rich(q.foot, c.foot);
    q.foot.hidden = !c.foot;
    if (card.loc) { card.open = node; placeCard(node); }
  };
  card.show = function (target, pin) {
    if (!cardContent(target)) return;
    if (card.open) card.hide(true);
    var id = target.getAttribute('data-sym'), entry = id ? registry[id] : null, own = figOfNode(target), hk = target.getAttribute('data-hk');
    var el = card.el;
    card.open = target; card.sym = entry ? id : null; card.pinned = !!pin;
    card.loc = own && hk ? { fig: own, hk: hk } : null;
    el.hidden = false;
    el.dataset.pinned = pin ? 'true' : 'false';
    card.refresh();
    if (card.loc) { own.hover(hk); card.fig = own; }
    else {
      placeCard(target);
      target.classList.add('is-lit');
      target.setAttribute('aria-describedby', 'bk-card');
      var formula = target.closest('.katex, .bk-formula');
      if (formula) formula.classList.add('has-lit');
      var fig = entry ? figOf(entry) : null;
      if (fig && entry.part) { fig.hover(entry.part); card.fig = fig; }
    }
    requestAnimationFrame(function () { if (card.open) el.dataset.on = 'true'; });
  };
  card.hide = function (force) {
    if (!card.open || (card.pinned && !force)) return;
    var t = card.open;
    if (!card.loc) {
      t.classList.remove('is-lit');
      t.removeAttribute('aria-describedby');
      var formula = t.closest('.katex, .bk-formula');
      if (formula) formula.classList.remove('has-lit');
    }
    if (card.fig) { card.fig.hover(null); card.fig = null; }
    card.el.dataset.on = 'false';
    card.el.hidden = true;
    card.open = null; card.sym = null; card.loc = null; card.pinned = false;
  };
  function symbols(defs) { Object.assign(registry, defs || {}); return registry; }

  function hoverable(n) {
    var el = n && n.closest ? n.closest('[data-sym],[data-tip]') : null;
    while (el && !(registry[el.getAttribute('data-sym')] || el.getAttribute('data-tip'))) el = el.parentElement ? el.parentElement.closest('[data-sym],[data-tip]') : null;
    return el;
  }
  function isCurrent(el) {
    return !!card.open && (el === card.open || (!!card.loc && el.getAttribute('data-hk') === card.loc.hk && figOfNode(el) === card.loc.fig));
  }
  var hoverBound = false;
  function bindHover() {
    if (hoverBound) return;
    hoverBound = true;
    function drop() { clearTimeout(card.timer); card.want = null; }
    function toggle(h) {
      drop();
      if (isCurrent(h) && card.pinned) card.hide(true); else card.show(h, true);
    }
    doc.addEventListener('pointerover', function (e) {
      if (orbiting) return;
      var h = hoverable(e.target);
      card.pt = { x: e.clientX, y: e.clientY };
      if (h && (isCurrent(h) || h === card.want)) return;
      drop();
      if (card.pinned) return;
      if (card.open) card.hide(false);
      if (!h) return;
      card.want = h;
      card.timer = setTimeout(function () { card.want = null; if (h.isConnected && !card.pinned) card.show(h, false); }, 120);
    });
    doc.addEventListener('pointermove', function (e) { if (card.want) card.pt = { x: e.clientX, y: e.clientY }; }, { passive: true });
    docEl.addEventListener('pointerleave', function () { drop(); if (card.open && !card.pinned) card.hide(false); });
    doc.addEventListener('focusin', function (e) {
      var t = e.target;
      if (t && t.hasAttribute && t.hasAttribute('data-sym') && hoverable(t) === t && !card.pinned && !isCurrent(t)) { drop(); card.show(t, false); }
    });
    doc.addEventListener('focusout', function (e) { if (card.open === e.target && !card.pinned) card.hide(false); });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { drop(); card.hide(true); return; }
      if ((e.key === 'Enter' || e.key === ' ') && e.target.hasAttribute && e.target.hasAttribute('data-sym') && hoverable(e.target) === e.target) { e.preventDefault(); toggle(e.target); }
    });
    doc.addEventListener('click', function (e) {
      if (orbiting || Date.now() < suppressClickUntil) return;
      var h = hoverable(e.target);
      card.pt = { x: e.clientX, y: e.clientY };
      if (h) toggle(h);
      else if (card.pinned && !e.target.closest('.bk-card, input, button, label, output')) card.hide(true);
    });
    root.addEventListener('resize', function () { if (card.open) placeCard(card.node() || card.open); });
  }

  function bindSymbols(scope) {
    var nodes = (scope || doc).querySelectorAll('[data-sym]');
    Array.prototype.forEach.call(nodes, function (el) {
      if (el.dataset.bkBound || el.namespaceURI === NS) return;
      el.dataset.bkBound = '1';
      var entry = registry[el.getAttribute('data-sym')];
      if (!entry) return;
      el.classList.add('bk-sym');
      el.setAttribute('tabindex', '0');
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', (entry.name || el.getAttribute('data-sym')) + ': what it is');
    });
  }

  var fitRaf = 0;
  function fitMath() {
    var nodes = doc.querySelectorAll('.bk-strip .katex-display > .katex, .bk-formula .katex-display > .katex'), i, jobs = [];
    for (i = 0; i < nodes.length; i++) nodes[i].style.fontSize = '';
    for (i = 0; i < nodes.length; i++) {
      var k = nodes[i], inner = k.querySelector('.katex-html'), room = k.parentNode.clientWidth;
      if (!inner || !room) continue;
      var need = inner.scrollWidth;
      if (need > room + 0.5) jobs.push([k, parseFloat(getComputedStyle(k).fontSize) * room / need]);
    }
    for (i = 0; i < jobs.length; i++) jobs[i][0].style.fontSize = (Math.floor(jobs[i][1] * 10) / 10) + 'px';
  }
  function fitSoon() { if (!fitRaf) fitRaf = requestAnimationFrame(function () { fitRaf = 0; fitMath(); padAll(); }); }
  function padAll() { Object.keys(B.figs).forEach(function (k) { var f = B.figs[k]; padTinyHits(f.svg, f.w, f.h, f.svg); }); }

  /* ------------------------------------------------------------------ 6. linked words and table rows */
  function bindLinks(scope) {
    var links = (scope || doc).querySelectorAll('.link-word[data-part], tr[data-part][data-fig]');
    Array.prototype.forEach.call(links, function (el) {
      if (el.dataset.bkBound) return;
      el.dataset.bkBound = '1';
      var part = el.getAttribute('data-part');
      function fig() { return B.figs[el.getAttribute('data-fig')]; }
      function on() { var f = fig(); if (f) f.hover(part); el.setAttribute('data-active', 'true'); }
      function off() { var f = fig(); if (f) f.hover(null); el.setAttribute('data-active', 'false'); }
      el.addEventListener('pointerenter', on);
      el.addEventListener('pointerleave', off);
      el.addEventListener('focus', on);
      el.addEventListener('blur', off);
      el.addEventListener('click', function () {
        var f = fig();
        if (!f) return;
        var pin = el.getAttribute('aria-pressed') !== 'true';
        Array.prototype.forEach.call(doc.querySelectorAll('[data-fig="' + f.id + '"][aria-pressed="true"]'), function (o) { o.setAttribute('aria-pressed', 'false'); });
        el.setAttribute('aria-pressed', pin ? 'true' : 'false');
        var step = el.closest('.bk-step');
        f.light(pin ? part : (step && step.classList.contains('is-active') ? step.getAttribute('data-part') : null));
      });
      if (el.tagName === 'TR') el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } });
    });
  }
  function bind(scope) { bindSymbols(scope); bindLinks(scope); }

  /* ------------------------------------------------------------------ 7. the spread */
  var SPLIT_HOME = 58, SPLIT_MIN = 25, SPLIT_MAX = 75;

  function spread(el, opts) {
    opts = opts || {};
    el = typeof el === 'string' ? doc.querySelector(el) : el;
    if (!el) throw new Error('Booster.spread: element not found');
    var body = el.querySelector('.bk-spread-body');
    if (!el.querySelector('.bk-spread-tools') && body) {
      var tools = doc.createElement('div');
      tools.className = 'bk-spread-tools';
      tools.innerHTML = '<div>' +
        '<span class="bk-spread-hint">' +
        '<span data-for="split">The figure stays put while you read. Drag the line between them to change the split.</span>' +
        '<span data-for="figure">Figure only. Step through the frames with the arrows, or bring the text back with the tab.</span>' +
        '<span data-for="text">Text only. The tab on the left brings the figure back.</span>' +
        '</span>' +
        '<span class="bk-modes" role="group" aria-label="Layout of this spread">' +
        '<button type="button" data-set-mode="figure" aria-pressed="false">Figure full</button><i></i>' +
        '<button type="button" data-set-mode="split" aria-pressed="true">Split</button><i></i>' +
        '<button type="button" data-set-mode="text" aria-pressed="false">Text full</button>' +
        '</span></div>';
      el.insertBefore(tools, body);
    }
    var stage = el.querySelector('.bk-stage'), divider = el.querySelector('.bk-divider');
    if (!divider && body && stage) {
      divider = doc.createElement('div');
      divider.className = 'bk-divider';
      stage.parentNode.insertBefore(divider, stage.nextSibling);
    }
    var frames = Array.prototype.slice.call(el.querySelectorAll('.bk-frame'));
    var steps = Array.prototype.slice.call(el.querySelectorAll('.bk-step'));
    var active = -1, mode = 'split', split = SPLIT_HOME, ticking = false;

    var bar = doc.createElement('div');
    bar.className = 'bk-stage-bar';
    bar.innerHTML = '<button type="button" class="bk-nav" data-go="-1" aria-label="Previous step">←</button>' +
      '<span class="bk-dots" role="tablist" aria-label="Frames"></span>' +
      '<span class="bk-caption" aria-live="polite"></span>' +
      '<button type="button" class="bk-nav" data-go="1" aria-label="Next step">→</button>';
    stage.appendChild(bar);
    var dots = bar.querySelector('.bk-dots'), caption = bar.querySelector('.bk-caption');
    frames.forEach(function (fr, i) {
      var d = doc.createElement('button');
      d.type = 'button'; d.className = 'bk-dot'; d.setAttribute('role', 'tab');
      d.setAttribute('aria-label', 'Frame ' + (i + 1) + (fr.getAttribute('data-title') ? ': ' + fr.getAttribute('data-title') : ''));
      d.addEventListener('click', function () { goFrame(fr.getAttribute('data-frame')); });
      dots.appendChild(d);
    });

    divider.setAttribute('role', 'separator');
    divider.setAttribute('aria-orientation', 'vertical');
    divider.setAttribute('tabindex', '0');
    divider.setAttribute('aria-label', 'Divider between figure and text. Arrow keys move it; Home, End and Enter jump.');
    divider.innerHTML = '<span class="bk-grip" aria-hidden="true"></span><span class="bk-ratio" aria-hidden="true"></span>';
    var ratio = divider.querySelector('.bk-ratio');

    var tabFig = doc.createElement('button');
    tabFig.type = 'button'; tabFig.className = 'bk-tab bk-tab-figure'; tabFig.innerHTML = '<span>Figure</span>';
    tabFig.setAttribute('aria-label', 'Bring the figure back');
    var tabText = doc.createElement('button');
    tabText.type = 'button'; tabText.className = 'bk-tab bk-tab-text'; tabText.innerHTML = '<span>Text</span>';
    tabText.setAttribute('aria-label', 'Bring the text back');
    body.appendChild(tabFig); body.appendChild(tabText);
    tabFig.addEventListener('click', function () { setMode('split', true); });
    tabText.addEventListener('click', function () { setMode('split', true); });

    function frameOf(step) { return step.getAttribute('data-frame'); }
    function activate(i, force) {
      if (!steps.length) return;
      i = Math.max(0, Math.min(steps.length - 1, i));
      if (i === active && !force) return;
      var prev = steps[active], step = steps[i], fid = frameOf(step);
      active = i;
      steps.forEach(function (s, k) { s.classList.toggle('is-active', k === i); });
      frames.forEach(function (fr, k) {
        var on = fr.getAttribute('data-frame') === fid;
        fr.classList.toggle('is-on', on);
        fr.setAttribute('aria-hidden', on ? 'false' : 'true');
        if (dots.children[k]) dots.children[k].setAttribute('aria-selected', on ? 'true' : 'false');
      });
      if (prev && prev !== step) {
        var pf = B.figs[prev.getAttribute('data-fig')];
        if (pf && pf !== B.figs[step.getAttribute('data-fig')]) pf.light(null);
        Array.prototype.forEach.call(prev.querySelectorAll('[aria-pressed="true"]'), function (o) { o.setAttribute('aria-pressed', 'false'); });
      }
      var f = B.figs[step.getAttribute('data-fig')];
      if (f) f.light(step.getAttribute('data-part') || null);
      caption.textContent = step.getAttribute('data-short') || '';
      bar.querySelector('[data-go="-1"]').disabled = i === 0;
      bar.querySelector('[data-go="1"]').disabled = i === steps.length - 1;
      if (typeof opts.onStep === 'function') opts.onStep(i, step);
    }
    function readingLine() {
      var strip = stripHeight();
      return strip + (root.innerHeight - strip) * 0.44;
    }
    function fromScroll() {
      ticking = false;
      if (mode !== 'split') return;
      var line = readingLine(), pick = 0;
      for (var i = 0; i < steps.length; i++) if (steps[i].getBoundingClientRect().top <= line) pick = i;
      activate(pick);
    }
    function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(fromScroll); } }
    function goStep(i) {
      i = Math.max(0, Math.min(steps.length - 1, i));
      if (mode !== 'split') { activate(i); return; }
      var top = steps[i].getBoundingClientRect().top + root.scrollY - readingLine() + 8;
      root.scrollTo({ top: top, behavior: root.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    function goFrame(fid) { for (var i = 0; i < steps.length; i++) if (frameOf(steps[i]) === fid) { goStep(i); return; } }
    bar.addEventListener('click', function (e) { var b = e.target.closest('[data-go]'); if (b) goStep(active + (+b.getAttribute('data-go'))); });
    stage.setAttribute('tabindex', '0');
    stage.setAttribute('aria-label', 'Figure stage. Arrow keys step through the frames.');
    stage.addEventListener('keydown', function (e) {
      if (e.target !== stage) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); goStep(active + 1); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); goStep(active - 1); }
    });

    function setSplit(v, keep) {
      split = Math.max(SPLIT_MIN, Math.min(SPLIT_MAX, v));
      el.style.setProperty('--split', split.toFixed(2) + '%');
      divider.setAttribute('aria-valuenow', String(Math.round(split)));
      divider.setAttribute('aria-valuemin', String(SPLIT_MIN));
      divider.setAttribute('aria-valuemax', String(SPLIT_MAX));
      ratio.textContent = Math.round(split) + ' / ' + (100 - Math.round(split));
      if (keep) store('bk-split', split.toFixed(1));
    }
    function setMode(m, keep) {
      var before = el.getBoundingClientRect().top;
      mode = m === 'figure' || m === 'text' ? m : 'split';
      el.dataset.mode = mode;
      Array.prototype.forEach.call(el.querySelectorAll('[data-set-mode]'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-set-mode') === mode ? 'true' : 'false'); });
      var after = el.getBoundingClientRect().top;
      if (Math.abs(after - before) > 1) root.scrollBy(0, after - before);
      if (mode === 'split') fromScroll(); else activate(Math.max(0, active), true);
      fitSoon();
      if (keep) store('bk-mode', mode);
    }
    Array.prototype.forEach.call(el.querySelectorAll('[data-set-mode]'), function (b) {
      b.addEventListener('click', function () { setMode(b.getAttribute('data-set-mode'), true); });
    });

    var drag = null, raf = 0;
    divider.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      e.preventDefault();
      divider.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, x: e.clientX };
      el.dataset.dragging = 'true';
      docEl.classList.add('bk-dragging');
    });
    divider.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      drag.x = e.clientX;
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = 0;
        if (!drag) return;
        var r = body.getBoundingClientRect(), pct = (drag.x - r.left) / r.width * 100;
        drag.over = drag.x < r.left + r.width * SPLIT_MIN / 100 - 48 ? 'text' : drag.x > r.left + r.width * SPLIT_MAX / 100 + 48 ? 'figure' : null;
        el.dataset.snap = drag.over || '';
        setSplit(pct, false);
      });
    });
    function endDrag(e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      var over = drag.over;
      drag = null;
      delete el.dataset.dragging; delete el.dataset.snap;
      docEl.classList.remove('bk-dragging');
      if (over) setMode(over, true); else setSplit(split, true);
      fitSoon();
    }
    divider.addEventListener('pointerup', endDrag);
    divider.addEventListener('pointercancel', endDrag);
    divider.addEventListener('lostpointercapture', endDrag);
    divider.addEventListener('dblclick', function () { setSplit(SPLIT_HOME, true); fitSoon(); });
    divider.addEventListener('keydown', function (e) {
      var step = e.shiftKey ? 10 : 2;
      if (e.key === 'ArrowLeft') { e.preventDefault(); setSplit(split - step, true); fitSoon(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); setSplit(split + step, true); fitSoon(); }
      else if (e.key === 'Home') { e.preventDefault(); setMode('text', true); }
      else if (e.key === 'End') { e.preventDefault(); setMode('figure', true); }
      else if (e.key === 'Enter') { e.preventDefault(); setSplit(SPLIT_HOME, true); fitSoon(); }
    });
    el.addEventListener('keydown', function (e) {
      if (e.target !== divider && !e.target.closest('.bk-modes')) return;
      if (e.key === '1') setMode('figure', true); else if (e.key === '2') setMode('split', true); else if (e.key === '3') setMode('text', true);
    });

    var saved = parseFloat(store('bk-split'));
    setSplit(isFinite(saved) ? saved : SPLIT_HOME, false);
    setMode('split', false);
    root.addEventListener('scroll', onScroll, { passive: true });
    root.addEventListener('resize', onScroll);
    activate(0, true);
    fromScroll();

    return { el: el, setMode: setMode, setSplit: function (v, keep) { setSplit(v, keep); fitSoon(); }, goStep: goStep, get active() { return active; }, get mode() { return mode; }, get split() { return split; } };
  }

  /* ------------------------------------------------------------------ 8. "How did it land?" */
  function copyText(str, input) {
    function fallback() {
      var ok = false;
      try { input.focus(); input.select(); ok = doc.execCommand('copy'); } catch (e) { ok = false; }
      return ok;
    }
    if (root.navigator.clipboard && typeof root.navigator.clipboard.writeText === 'function') return root.navigator.clipboard.writeText(str).then(function () { return true; }, fallback);
    return Promise.resolve(fallback());
  }
  function checkin(el, opts) {
    opts = opts || {};
    el = typeof el === 'string' ? doc.querySelector(el) : el;
    if (!el) return null;
    var rows = Array.prototype.slice.call(el.querySelectorAll('.ci-row')), CI = {};
    var cmdEl = el.querySelector('.ci-cmd input'), status = el.querySelector('.ci-status'), dl = el.querySelector('.ci-dl'), copy = el.querySelector('.ci-copy');
    var cliBase = opts.cli || 'fable-lecture profile checkin';
    function update() {
      var groups = { solid: [], shaky: [], lost: [] }, marked = 0;
      Object.keys(CI).forEach(function (k) { if (CI[k]) { groups[CI[k]].push(k); marked++; } });
      var cmd = cliBase + ' ' + opts.topic;
      ['solid', 'shaky', 'lost'].forEach(function (g) { if (groups[g].length) cmd += ' --' + g + ' ' + groups[g].join(','); });
      if (cmdEl) cmdEl.value = cmd;
      var receipt = { topic: opts.topic, page: opts.page, kind: 'light-check-in', evidence: 'self-report', at: new Date().toISOString(), concepts: CI, command: cmd };
      if (dl) dl.setAttribute('href', 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(receipt, null, 2)));
      if (status) status.textContent = marked ? marked + ' of ' + rows.length + ' marked.' : 'Mark at least one idea; unmarked ideas are left out of the command.';
    }
    rows.forEach(function (row) {
      var k = row.getAttribute('data-concept');
      CI[k] = null;
      Array.prototype.forEach.call(row.querySelectorAll('.ci-opt'), function (b) {
        b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', function () {
          var v = b.getAttribute('data-val');
          CI[k] = CI[k] === v ? null : v;
          Array.prototype.forEach.call(row.querySelectorAll('.ci-opt'), function (o) { o.setAttribute('aria-pressed', CI[k] === o.getAttribute('data-val') ? 'true' : 'false'); });
          update();
        });
      });
    });
    if (copy && cmdEl) {
      copy.addEventListener('click', function () {
        copyText(cmdEl.value, cmdEl).then(function (ok) {
          if (status) status.textContent = ok ? 'Copied. Paste it into your terminal to record the check-in.' : 'Copy was blocked; select the command and copy it by hand.';
        });
      });
    }
    update();
    return { state: CI };
  }

  /* ------------------------------------------------------------------ 9. Auto-DOM + Boot */
  function ensureMasthead(scope) {
    if (!scope || scope.querySelector('.masthead')) return;
    var title = scope.getAttribute('data-title');
    if (!title) return;
    var kicker = scope.getAttribute('data-kicker') || '';
    var deck = scope.getAttribute('data-deck') || '';
    var byline = scope.getAttribute('data-byline') || '';
    var hdr = doc.createElement('header');
    hdr.className = 'masthead';
    if (kicker) {
      var ks = doc.createElement('span');
      ks.className = 'kicker';
      ks.textContent = kicker;
      hdr.appendChild(ks);
    }
    var h1 = doc.createElement('h1');
    var sp = doc.createElement('span');
    sp.className = 'ovp';
    sp.setAttribute('data-ink', title);
    sp.textContent = title;
    h1.appendChild(sp);
    hdr.appendChild(h1);
    if (deck) {
      var dp = doc.createElement('p');
      dp.className = 'deck';
      dp.innerHTML = deck;
      hdr.appendChild(dp);
    }
    if (byline) {
      var by = doc.createElement('div');
      by.className = 'byline';
      byline.split('|').map(function (s) { return s.trim(); }).filter(Boolean).forEach(function (part) {
        var bsp = doc.createElement('span');
        bsp.textContent = part;
        by.appendChild(bsp);
      });
      if (by.childNodes.length) hdr.appendChild(by);
    }
    var reg = doc.createElementNS(NS, 'svg');
    reg.setAttribute('class', 'regmark');
    reg.setAttribute('viewBox', '0 0 46 46');
    reg.setAttribute('aria-hidden', 'true');
    reg.innerHTML = '<g class="rp" fill="none" stroke="currentColor" stroke-width="1.6" transform="translate(3 2.5)"><circle cx="20" cy="20" r="9"/><path d="M4 20h32M20 4v32"/></g>' +
      '<g fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="20" cy="20" r="9"/><path d="M4 20h32M20 4v32"/></g>';
    hdr.appendChild(reg);
    scope.insertBefore(hdr, scope.firstChild);
    if (!doc.title) doc.title = title;
  }

  function autoOvp(scope) {
    if (!scope) return;
    Array.prototype.forEach.call(scope.querySelectorAll('h1, h2'), function (h) {
      if (h.querySelector('.ovp')) return;
      if (h.children.length > 0) return;
      var txt = (h.textContent || '').trim();
      if (!txt) return;
      var sp = doc.createElement('span');
      sp.className = 'ovp';
      sp.setAttribute('data-ink', txt);
      sp.textContent = txt;
      h.textContent = '';
      h.appendChild(sp);
    });
    Array.prototype.forEach.call(scope.querySelectorAll('.sec-no'), function (n) {
      if (n.classList.contains('ovp') || n.querySelector('.ovp')) return;
      var txt = (n.textContent || '').trim();
      if (!txt) return;
      n.classList.add('ovp');
      n.setAttribute('data-ink', txt);
    });
  }

  var initRan = false;
  function init(opts) {
    opts = opts || {};
    patchFable();
    buildCard();
    var paper = opts.paper || docEl.dataset.paper || (docEl.dataset.theme === 'night' ? 'pitch' : 'soft-cream');
    var glow = opts.glow || docEl.dataset.glow || 'plate';
    if (opts.remember) { paper = store('bk-paper') || paper; glow = store('bk-glow') || glow; }
    setPaper(paper, false);
    setGlow(glow, false);
    bindHover();
    if (!initRan) {
      initRan = true;
      root.addEventListener('resize', fitSoon);
      var inked = 0;
      function reprint() {
        if (inked) return;
        inked = requestAnimationFrame(function () {
          inked = 0;
          if (typeof F.fontsReady === 'function') F.fontsReady();
          Object.keys(B.figs).forEach(function (k) { B.figs[k].redraw(); });
          fitMath();
          if (card.open) card.refresh();
        });
      }
      if (doc.fonts) {
        if (doc.fonts.ready) doc.fonts.ready.then(reprint);
        if (doc.fonts.addEventListener) doc.fonts.addEventListener('loadingdone', reprint);
      }
    }
  }

  function boot(cfg) {
    cfg = cfg || {};
    var scope = cfg.scope ? (typeof cfg.scope === 'string' ? doc.querySelector(cfg.scope) : cfg.scope) : (doc.querySelector('article.mono, main.mono') || doc.body);
    var D = cfg.data !== undefined ? cfg.data : root.DATA;
    var report = null;
    if (D && typeof D.verify === 'function') {
      report = D.verify(D);
      if (report && report.errors > 0) throw new Error('Data verify failed: ' + report.errors + ' errors');
    }

    init(cfg.init || {});
    ensureMasthead(scope);
    autoOvp(scope);
    if (cfg.macros) macros(cfg.macros);

    var ctx = {
      data: D, B: B, report: report, scope: scope,
      figs: B.figs, spreads: {}, numbers: {}, symbols: registry,
      checkin: null, state: Object.assign({}, cfg.state || {})
    };

    if (typeof cfg.prepare === 'function') cfg.prepare(ctx);

    var numMap = typeof cfg.numbers === 'function' ? cfg.numbers(D, B, ctx) : (cfg.numbers || {});
    ctx.numbers = numMap || {};
    fillTex(ctx.numbers, scope);

    var symMap = typeof cfg.symbols === 'function' ? cfg.symbols(D, B, ctx) : (cfg.symbols || {});
    if (symMap) symbols(symMap);

    var figSpecs = typeof cfg.figures === 'function' ? cfg.figures(D, B, ctx) : (cfg.figures || {});
    if (figSpecs && typeof figSpecs === 'object') {
      Object.keys(figSpecs).forEach(function (key) {
        var spec = Object.assign({}, figSpecs[key]);
        var host = spec.host || ('#fig-' + key);
        delete spec.host;
        if (!spec.id) spec.id = key;
        figure(host, spec);
      });
    }

    math(scope);
    bind(scope);

    if (Array.isArray(cfg.spreads)) {
      cfg.spreads.forEach(function (sel, idx) {
        var el = typeof sel === 'string' ? doc.querySelector(sel) : sel;
        if (el) ctx.spreads[el.id || ('spread' + idx)] = spread(el);
      });
    } else if (cfg.spreads !== false) {
      Array.prototype.forEach.call(scope.querySelectorAll('.bk-spread'), function (el, idx) {
        ctx.spreads[el.id || ('spread' + idx)] = spread(el);
      });
    }

    if (cfg.checkin) {
      var ciHost = cfg.checkin.host || '#checkin';
      var ciEl = typeof ciHost === 'string' ? doc.querySelector(ciHost) : ciHost;
      if (ciEl) {
        ctx.checkin = checkin(ciEl, Object.assign({
          topic: cfg.checkin.topic || 'lesson',
          page: cfg.checkin.page || docEl.dataset.page || 'lecture'
        }, cfg.checkin));
      }
    }

    var colEl = doc.getElementById('colophon');
    if (cfg.colophon) {
      if (!colEl) {
        colEl = doc.createElement('footer');
        colEl.className = 'colophon';
        colEl.id = 'colophon';
        scope.appendChild(colEl);
      }
      colEl.innerHTML = typeof cfg.colophon === 'function' ? cfg.colophon(ctx) : String(cfg.colophon);
    } else if (colEl && !colEl.innerHTML.trim() && D && D.provenance) {
      var pv = D.provenance;
      colEl.innerHTML =
        '<span><b>Colophon</b></span>' +
        '<span>Data: ' + escHtml(pv.name || 'toy') + (pv.measured === false ? ', a hand-sized toy' : '') + '</span>' +
        (report && report.checks ? '<span>Verifier passed ' + report.checks.toLocaleString('en-US') + ' checks on load</span>' : '') +
        '<span>' + (inks && inks.night ? 'Two inks on Pitch Black paper' : 'Two inks on Soft Cream paper') + '</span>';
    }

    if (typeof cfg.onBoot === 'function') cfg.onBoot(ctx);

    card.refresh();
    fitSoon();
    root.__BOOT__ = ctx;
    return ctx;
  }

  var B = {
    PAPERS: PAPERS, GLOWS: GLOWS, figs: {},
    init: init, boot: boot, setPaper: setPaper, setGlow: setGlow, inks: function () { return inks; },
    figure: figure, dot: dot, padTinyHits: padTinyHits,
    macros: macros, math: math, fitMath: fitMath, tex: tex,
    fill: fill, fillTex: fillTex, fillNumbers: fillTex, fmt: fmt,
    symbols: symbols, card: card, bind: bind,
    spread: spread, checkin: checkin,
    ensureMasthead: ensureMasthead, autoOvp: autoOvp
  };
  root.Booster = B;
})(window);
