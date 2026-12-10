/* Browser & Node-runnable SVG geometry linter for Fable Lecture figures.
 * Ported from plugin-fable/kit/kernel/film.js and fable.js (and Phase 3 booster/svg-lint.js).
 * Operates on live rendered <svg> elements in SVG viewBox coordinate space, or pure geometry
 * descriptors via auditGeometry().
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && typeof root === 'object') root.SvgLint = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var SKIP_TAGS = {
    defs: 1, clippath: 1, mask: 1, pattern: 1, filter: 1, marker: 1,
    title: 1, desc: 1, metadata: 1
  };
  var SKIP_CLASSES = ['bk-cue', 'bk-mark', 'bk-plate', 'bk-hits', 'bk-hit', 'bk-hit-pad'];
  var measureCtx = null;

  function getMeasureCtx() {
    if (!measureCtx && typeof document !== 'undefined') {
      var c = document.createElement('canvas');
      measureCtx = c.getContext('2d');
    }
    return measureCtx;
  }

  function hasSkipClass(el) {
    if (!el || !el.classList) return false;
    for (var i = 0; i < SKIP_CLASSES.length; i++) {
      if (el.classList.contains(SKIP_CLASSES[i])) return true;
    }
    return false;
  }

  /* Walk from el up to (not including) svg to inspect SVG-local visibility and opacity.
     Stops at svg so an inactive HTML .bk-frame (visibility: hidden; opacity: 0) does not
     cause its child SVG elements to appear hidden before/during inspection. */
  function inspectAncestorState(el, svg) {
    var opacity = 1;
    var ancestorOpacity = 1;
    var p = el;
    while (p && p !== svg) {
      var tag = (p.tagName || '').toLowerCase();
      if (SKIP_TAGS[tag] || hasSkipClass(p)) return { skip: true, opacity: 0, ancestorOpacity: 0 };
      var dispAttr = p.getAttribute ? p.getAttribute('display') : null;
      var dispStyle = p.style ? p.style.display : '';
      if (dispAttr === 'none' || dispStyle === 'none') return { skip: true, opacity: 0, ancestorOpacity: 0 };
      var visAttr = p.getAttribute ? p.getAttribute('visibility') : null;
      var visStyle = p.style ? p.style.visibility : '';
      if (visAttr === 'hidden' || visStyle === 'hidden') return { skip: true, opacity: 0, ancestorOpacity: 0 };
      var opVal = p.style && p.style.opacity !== '' ? p.style.opacity : (p.getAttribute ? p.getAttribute('opacity') : null);
      if (opVal != null && opVal !== '') {
        var f = parseFloat(opVal);
        if (isFinite(f)) {
          opacity *= f;
          if (p !== el) ancestorOpacity *= f;
        }
      }
      p = p.parentNode;
    }
    return { skip: opacity < 0.05, opacity: opacity, ancestorOpacity: ancestorOpacity };
  }

  function partTokens(el, svg) {
    var p = el;
    while (p && p !== svg) {
      if (p.getAttribute) {
        var dp = p.getAttribute('data-part');
        if (dp) {
          var raw = dp.trim().split(/\s+/).filter(Boolean);
          var named = raw.filter(function (t) { return t.charAt(0) !== '~'; });
          return named.length ? named : raw;
        }
      }
      p = p.parentNode;
    }
    return [];
  }

  function samePart(aTokens, bTokens) {
    if (!aTokens || !bTokens || !aTokens.length || !bTokens.length) return false;
    for (var i = 0; i < aTokens.length; i++) {
      for (var j = 0; j < bTokens.length; j++) {
        if (aTokens[i] === bTokens[j]) return true;
      }
    }
    return false;
  }

  function partLabel(tokens) {
    return tokens && tokens.length ? tokens.join(' ') : 'page';
  }

  function getViewBox(svg) {
    var vb = svg.viewBox && svg.viewBox.baseVal;
    if (vb && vb.width > 0 && vb.height > 0) {
      return { x: vb.x, y: vb.y, w: vb.width, h: vb.height };
    }
    var w = parseFloat(svg.getAttribute('width')) || 1000;
    var h = parseFloat(svg.getAttribute('height')) || 760;
    return { x: 0, y: 0, w: w, h: h };
  }

  function getElementMatrix(el, svg, rootCtm) {
    if (rootCtm && el.getScreenCTM) {
      try {
        var ec = el.getScreenCTM();
        if (ec) return rootCtm.inverse().multiply(ec);
      } catch (e) {}
    }
    if (el.getCTM && svg.getCTM) {
      try {
        var sc = svg.getCTM();
        var lc = el.getCTM();
        if (sc && lc) return sc.inverse().multiply(lc);
      } catch (e) {}
    }
    return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  }

  function xf(m, x, y) {
    return [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
  }

  function ctmScale(m) {
    var sx = Math.hypot(m.a, m.b);
    var sy = Math.hypot(m.c, m.d);
    return (sx + sy) / 2 || 1;
  }

  function transformBox(m, x, y, w, h) {
    var pts = [
      xf(m, x, y),
      xf(m, x + w, y),
      xf(m, x + w, y + h),
      xf(m, x, y + h)
    ];
    return polyBBox(pts);
  }

  function domRectToViewBox(r, svg, vb, rootCtm) {
    if (rootCtm && typeof DOMPoint === 'function') {
      try {
        var inv = rootCtm.inverse();
        var p0 = new DOMPoint(r.left, r.top).matrixTransform(inv);
        var p1 = new DOMPoint(r.right, r.bottom).matrixTransform(inv);
        var x = Math.min(p0.x, p1.x);
        var y = Math.min(p0.y, p1.y);
        return { x: x, y: y, w: Math.abs(p1.x - p0.x), h: Math.abs(p1.y - p0.y) };
      } catch (e) {}
    }
    var sr = svg.getBoundingClientRect();
    if (!sr || !(sr.width > 0 && sr.height > 0)) return null;
    var sx = vb.w / sr.width;
    var sy = vb.h / sr.height;
    return {
      x: vb.x + (r.left - sr.left) * sx,
      y: vb.y + (r.top - sr.top) * sy,
      w: r.width * sx,
      h: r.height * sy
    };
  }

  /* ---- Color & WCAG contrast helpers ---- */
  function normColor(c) {
    if (!c) return '';
    return String(c).trim().toLowerCase().replace(/\s+/g, '');
  }

  function parseColor(c) {
    if (c && typeof c === 'object' && typeof c.r === 'number') {
      return { r: c.r, g: c.g, b: c.b, a: c.a == null ? 1 : c.a };
    }
    var s = normColor(c);
    if (!s || s === 'none' || s === 'transparent' || /^url\(/i.test(s)) return null;
    if (s === 'black') return { r: 0, g: 0, b: 0, a: 1 };
    if (s === 'white') return { r: 255, g: 255, b: 255, a: 1 };
    var m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/);
    if (m) {
      var h = m[1];
      if (h.length === 3) {
        return { r: parseInt(h[0] + h[0], 16), g: parseInt(h[1] + h[1], 16), b: parseInt(h[2] + h[2], 16), a: 1 };
      }
      var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
      var a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
      return { r: r, g: g, b: b, a: a };
    }
    m = s.match(/^rgba?\((\d+(?:\.\d+)?),(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)(?:,(\d*(?:\.\d+)?))?\)$/);
    if (m) {
      var alpha = m[4] != null ? parseFloat(m[4]) : 1;
      if (!isFinite(alpha)) alpha = 1;
      return { r: +m[1], g: +m[2], b: +m[3], a: Math.max(0, Math.min(1, alpha)) };
    }
    return null;
  }

  function isPinkColor(c) {
    var s = normColor(c);
    if (s === '#ff4f8b' || s === 'rgb(255,79,139)') return true;
    var p = parseColor(c);
    return !!p && p.a > 0 && Math.abs(p.r - 255) <= 1 && Math.abs(p.g - 79) <= 1 && Math.abs(p.b - 139) <= 1;
  }

  function isVisibleColor(c) {
    var s = normColor(c);
    return !!s && s !== 'none' && s !== 'transparent' && s !== 'rgba(0,0,0,0)';
  }

  function blendOver(fg, bg, extraAlpha) {
    var f = parseColor(fg), b = parseColor(bg);
    if (!f || !b) return f || b;
    var a = Math.max(0, Math.min(1, (f.a == null ? 1 : f.a) * (extraAlpha == null ? 1 : extraAlpha)));
    return {
      r: b.r * (1 - a) + f.r * a,
      g: b.g * (1 - a) + f.g * a,
      b: b.b * (1 - a) + f.b * a,
      a: 1
    };
  }

  function relLum(rgb) {
    function ch(v) {
      v = Math.max(0, Math.min(255, v)) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    }
    return 0.2126 * ch(rgb.r) + 0.7152 * ch(rgb.g) + 0.0722 * ch(rgb.b);
  }

  function contrastRatio(fg, bg) {
    var f = parseColor(fg), b = parseColor(bg);
    if (!f || !b) return 21;
    var eff = f.a < 1 ? blendOver(f, b, 1) : f;
    var l1 = relLum(eff), l2 = relLum(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  /* Tight vertical glyph bounds for single-line <text> so tall display em-boxes
     (like Big Shoulders Display) do not cause phantom collisions above/below digits. */
  function tightTextBox(el, bb, m) {
    var rawTf = el.getAttribute('transform') || '';
    if (rawTf && /rotate|skew|matrix/i.test(rawTf)) {
      return transformBox(m, bb.x, bb.y, bb.width, bb.height);
    }
    var tspans = el.querySelectorAll('tspan');
    var hasMultiDy = false;
    for (var i = 0; i < tspans.length; i++) {
      var dy = tspans[i].getAttribute('dy');
      if (dy && parseFloat(dy) !== 0) { hasMultiDy = true; break; }
    }
    var y0 = bb.y;
    var y1 = bb.y + bb.height;
    var yBaseAttr = el.getAttribute('y');
    var yb = yBaseAttr != null ? parseFloat(yBaseAttr) : NaN;
    var ctx = getMeasureCtx();
    var str = (el.textContent || '').trim();
    if (!hasMultiDy && isFinite(yb) && ctx && str && typeof getComputedStyle === 'function') {
      var ref = tspans.length ? tspans[0] : el;
      var cs = getComputedStyle(ref);
      var fsize = parseFloat(cs.fontSize) || 16;
      var fstyle = cs.fontStyle || 'normal';
      var fweight = cs.fontWeight || '400';
      var ffamily = cs.fontFamily || 'sans-serif';
      ctx.font = fstyle + ' ' + fweight + ' ' + fsize + 'px ' + ffamily;
      var met = ctx.measureText(str);
      if (met && met.actualBoundingBoxAscent > 0) {
        var asc = met.actualBoundingBoxAscent;
        var desc = Math.max(0, met.actualBoundingBoxDescent || 0);
        var ty0 = Math.max(bb.y, yb - asc - 1);
        var ty1 = Math.min(bb.y + bb.height, yb + desc + 1);
        if (ty1 > ty0 + 1) {
          y0 = ty0;
          y1 = ty1;
        }
      }
    }
    return transformBox(m, bb.x, y0, bb.width, y1 - y0);
  }

  function extractKaTeXTex(fo) {
    var ann = fo.querySelector('.katex-mathml annotation[encoding="application/x-tex"], annotation');
    if (ann && ann.textContent) {
      var t = ann.textContent.trim();
      t = t.replace(/^\\boldsymbol\{([\s\S]*)\}$/, '$1').trim();
      if (t) return t;
    }
    var kh = fo.querySelector('.katex-html');
    if (kh && kh.textContent) return kh.textContent.replace(/\u200b/g, '').trim();
    return (fo.textContent || '').replace(/\u200b/g, '').trim();
  }

  function extractTexts(svg, vb, rootCtm) {
    var raw = [];
    var textEls = svg.querySelectorAll('text');
    var i;
    for (i = 0; i < textEls.length; i++) {
      var el = textEls[i];
      if (el.closest('foreignObject')) continue;
      var st = inspectAncestorState(el, svg);
      if (st.skip) continue;
      var str = (el.textContent || '').trim();
      if (!str) continue;
      var bb;
      try { bb = el.getBBox(); } catch (e) { continue; }
      if (!bb || !(bb.width > 0 && bb.height > 0)) continue;
      var m = getElementMatrix(el, svg, rootCtm);
      var box = tightTextBox(el, bb, m);
      var refEl = el.querySelector('tspan') || el;
      var cs = typeof getComputedStyle === 'function' ? getComputedStyle(refEl) : null;
      var fillCol = refEl.getAttribute('fill') || (cs ? cs.fill : '');
      var strokeCol = refEl.getAttribute('stroke') || (cs ? cs.stroke : '');
      var fOpAttr = refEl.getAttribute('fill-opacity');
      var fOp = fOpAttr != null ? parseFloat(fOpAttr) : (cs && cs.fillOpacity !== '' ? parseFloat(cs.fillOpacity) : 1);
      if (!isFinite(fOp)) fOp = 1;
      var size = (cs ? parseFloat(cs.fontSize) : 0) || box.h;
      size *= ctmScale(m);
      var pt = partTokens(el, svg);
      raw.push({
        str: str,
        bb: box,
        size: size,
        math: false,
        part: pt,
        partStr: partLabel(pt),
        fill: fillCol,
        stroke: strokeCol,
        hasStroke: isVisibleColor(strokeCol),
        opacity: st.opacity * fOp,
        ancestorOpacity: st.ancestorOpacity,
        el: el
      });
    }

    /* Deduplicate Overprint two-plate numerals (L.num): a pink misregistered plate
       printed immediately before the violet/cyan ink plate, offset by MIS ~ [2..6, 2..5]. */
    var drop = {};
    for (i = 0; i < raw.length; i++) {
      var a = raw[i];
      for (var j = 0; j < raw.length; j++) {
        if (i === j) continue;
        var b = raw[j];
        if (a.str !== b.str) continue;
        if (Math.abs(a.size - b.size) > 2) continue;
        if (a.partStr !== b.partStr) continue;
        var dx = a.bb.x - b.bb.x;
        var dy = a.bb.y - b.bb.y;
        if (dx >= 0.5 && dx <= 10 && dy >= 0.5 && dy <= 10 && (isPinkColor(a.fill) || b.hasStroke)) {
          drop[i] = true;
          break;
        }
      }
    }

    var out = [];
    for (i = 0; i < raw.length; i++) {
      if (!drop[i]) out.push(raw[i]);
    }

    var fos = svg.querySelectorAll('foreignObject');
    for (i = 0; i < fos.length; i++) {
      var fo = fos[i];
      var fst = inspectAncestorState(fo, svg);
      if (fst.skip) continue;
      var khtml = fo.querySelector('.katex-html');
      var target = khtml || fo.firstElementChild || fo;
      var r = target.getBoundingClientRect ? target.getBoundingClientRect() : null;
      if (!r || !(r.width > 0 && r.height > 0)) continue;
      var fbox = domRectToViewBox(r, svg, vb, rootCtm);
      if (!fbox || !(fbox.w > 0 && fbox.h > 0)) continue;
      var kcs = typeof getComputedStyle === 'function' ? getComputedStyle(fo.firstElementChild || fo) : null;
      var fsize = (kcs ? parseFloat(kcs.fontSize) : 0) || fbox.h;
      var fparts = partTokens(fo, svg);
      out.push({
        str: extractKaTeXTex(fo) || '(math)',
        bb: fbox,
        size: fsize,
        math: true,
        part: fparts,
        partStr: partLabel(fparts),
        opacity: fst.opacity,
        ancestorOpacity: fst.ancestorOpacity,
        el: fo
      });
    }
    return out;
  }

  function resamplePolyline(pts, maxStep, closed) {
    if (!pts || pts.length < 2) return pts || [];
    var out = [pts[0]];
    var n = pts.length;
    var limit = closed ? n : n - 1;
    for (var i = 0; i < limit; i++) {
      var a = pts[i];
      var b = pts[(i + 1) % n];
      var len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      var steps = Math.max(1, Math.ceil(len / maxStep));
      for (var k = 1; k <= steps; k++) {
        if (closed && i === limit - 1 && k === steps) break;
        var t = k / steps;
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    return out;
  }

  function sampleSinglePath(pathEl, m, stepUnits) {
    var total = 0;
    try { total = pathEl.getTotalLength(); } catch (e) { return null; }
    if (!(total > 0) || !isFinite(total)) return null;
    var sc = ctmScale(m);
    var worldLen = total * sc;
    var count = Math.max(2, Math.min(240, Math.ceil(worldLen / stepUnits)));
    var pts = [];
    for (var i = 0; i <= count; i++) {
      var p = pathEl.getPointAtLength((total * i) / count);
      pts.push(xf(m, p.x, p.y));
    }
    return pts;
  }

  /* Split multi-M uppercase paths cleanly so disconnected subpaths do not join across empty space. */
  function samplePathSubpaths(pathEl, m, stepUnits) {
    var d = (pathEl.getAttribute('d') || '').trim();
    if (!d) return [];
    var mCount = (d.match(/[Mm]/g) || []).length;
    if (mCount <= 1 || !pathEl.parentNode) {
      var single = sampleSinglePath(pathEl, m, stepUnits);
      return single ? [{ pts: single, closed: /[Zz]\s*$/.test(d) }] : [];
    }
    if (/^M[^m]*$/.test(d)) {
      var parts = d.split(/(?=M)/).map(function (s) { return s.trim(); }).filter(Boolean);
      if (parts.length > 1 && parts.length <= 64) {
        var ns = 'http://www.w3.org/2000/svg';
        var doc = pathEl.ownerDocument;
        var tmp = doc.createElementNS(ns, 'path');
        var res = [];
        pathEl.parentNode.appendChild(tmp);
        try {
          for (var i = 0; i < parts.length; i++) {
            tmp.setAttribute('d', parts[i]);
            var sp = sampleSinglePath(tmp, m, stepUnits);
            if (sp && sp.length >= 2) res.push({ pts: sp, closed: /[Zz]\s*$/.test(parts[i]) });
          }
        } finally {
          pathEl.parentNode.removeChild(tmp);
        }
        if (res.length) return res;
      }
    }
    var fallback = sampleSinglePath(pathEl, m, stepUnits);
    return fallback ? [{ pts: fallback, closed: /[Zz]\s*$/.test(d) }] : [];
  }

  function sampleElementGeoms(el, m, stepUnits) {
    var tag = (el.tagName || '').toLowerCase();
    var i, pts;
    if (tag === 'line') {
      var x1 = parseFloat(el.getAttribute('x1')) || 0;
      var y1 = parseFloat(el.getAttribute('y1')) || 0;
      var x2 = parseFloat(el.getAttribute('x2')) || 0;
      var y2 = parseFloat(el.getAttribute('y2')) || 0;
      pts = resamplePolyline([xf(m, x1, y1), xf(m, x2, y2)], stepUnits, false);
      return [{ pts: pts, closed: false }];
    }
    if (tag === 'rect') {
      var rx = parseFloat(el.getAttribute('x')) || 0;
      var ry = parseFloat(el.getAttribute('y')) || 0;
      var rw = parseFloat(el.getAttribute('width')) || 0;
      var rh = parseFloat(el.getAttribute('height')) || 0;
      if (!(rw > 0 && rh > 0)) return [];
      pts = [
        xf(m, rx, ry),
        xf(m, rx + rw, ry),
        xf(m, rx + rw, ry + rh),
        xf(m, rx, ry + rh)
      ];
      return [{ pts: pts, closed: true }];
    }
    if (tag === 'circle' || tag === 'ellipse') {
      var cx = parseFloat(el.getAttribute('cx')) || 0;
      var cy = parseFloat(el.getAttribute('cy')) || 0;
      var rrx = tag === 'circle' ? (parseFloat(el.getAttribute('r')) || 0) : (parseFloat(el.getAttribute('rx')) || 0);
      var rry = tag === 'circle' ? rrx : (parseFloat(el.getAttribute('ry')) || 0);
      if (!(rrx > 0 && rry > 0)) return [];
      pts = [];
      for (i = 0; i < 24; i++) {
        var ang = (Math.PI * 2 * i) / 24;
        pts.push(xf(m, cx + rrx * Math.cos(ang), cy + rry * Math.sin(ang)));
      }
      return [{ pts: pts, closed: true }];
    }
    if (tag === 'polyline' || tag === 'polygon') {
      var rawPts = [];
      if (el.points && el.points.length) {
        for (i = 0; i < el.points.length; i++) {
          rawPts.push(xf(m, el.points[i].x, el.points[i].y));
        }
      }
      if (rawPts.length < 2) return [];
      var closed = tag === 'polygon';
      return [{ pts: resamplePolyline(rawPts, stepUnits, closed), closed: closed }];
    }
    if (tag === 'path') {
      return samplePathSubpaths(el, m, stepUnits);
    }
    return [];
  }

  function polyBBox(P) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (var i = 0; i < P.length; i++) {
      if (P[i][0] < x0) x0 = P[i][0];
      if (P[i][1] < y0) y0 = P[i][1];
      if (P[i][0] > x1) x1 = P[i][0];
      if (P[i][1] > y1) y1 = P[i][1];
    }
    return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
  }

  function polyArea(P) {
    if (!P || P.length < 3) return 0;
    var sum = 0;
    for (var i = 0, j = P.length - 1; i < P.length; j = i++) {
      sum += P[j][0] * P[i][1] - P[i][0] * P[j][1];
    }
    return Math.abs(sum) / 2;
  }

  function extractGeometry(svg, rootCtm) {
    var lines = [];
    var solids = [];
    var els = svg.querySelectorAll('path, line, polyline, polygon, rect, circle, ellipse');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.closest('foreignObject')) continue;
      var st = inspectAncestorState(el, svg);
      if (st.skip) continue;
      var tag = (el.tagName || '').toLowerCase();
      var cs = typeof getComputedStyle === 'function' ? getComputedStyle(el) : null;
      var strokeAttr = el.getAttribute('stroke');
      var strokeVal = strokeAttr != null ? strokeAttr : (cs ? cs.stroke : '');
      var swAttr = el.getAttribute('stroke-width');
      var sw = swAttr != null ? parseFloat(swAttr) : (cs ? parseFloat(cs.strokeWidth) : 0);
      var sOpAttr = el.getAttribute('stroke-opacity');
      var sOp = sOpAttr != null ? parseFloat(sOpAttr) : (cs && cs.strokeOpacity !== '' ? parseFloat(cs.strokeOpacity) : 1);
      if (!isFinite(sOp)) sOp = 1;
      var hasStroke = isVisibleColor(strokeVal) && sw > 0 && (sOp * st.opacity) >= 0.05;

      var fillAttr = el.getAttribute('fill');
      var fillVal = fillAttr != null ? fillAttr : (cs ? cs.fill : '');
      var fOpAttr = el.getAttribute('fill-opacity');
      var fOp = fOpAttr != null ? parseFloat(fOpAttr) : (cs && cs.fillOpacity !== '' ? parseFloat(cs.fillOpacity) : 1);
      if (!isFinite(fOp)) fOp = 1;
      var effFillAlpha = fOp * st.opacity;
      var isFillPaint = isVisibleColor(fillVal) && !/^url\(/i.test(normColor(fillVal));
      /* Skip faint translucent washes (fill-opacity <= 0.22, e.g. Frame 3a's pale pink plane) */
      var hasSolid = tag !== 'line' && tag !== 'polyline' && isFillPaint && effFillAlpha > 0.22;

      if (!hasStroke && !hasSolid) continue;

      var m = getElementMatrix(el, svg, rootCtm);
      var sc = ctmScale(m);
      var parts = partTokens(el, svg);
      var pLabel = partLabel(parts);
      var geoms = sampleElementGeoms(el, m, 10);
      var dashAttr = el.getAttribute('stroke-dasharray') || (cs ? cs.strokeDasharray : '');
      var dashed = !!dashAttr && dashAttr !== 'none';

      for (var g = 0; g < geoms.length; g++) {
        var gm = geoms[g];
        if (!gm.pts || gm.pts.length < 2) continue;
        if (hasStroke) {
          var strokePts = gm.closed ? gm.pts.concat([gm.pts[0]]) : gm.pts;
          lines.push({
            P: strokePts,
            hw: (sw * sc) / 2,
            dashed: dashed,
            closed: gm.closed,
            part: parts,
            partStr: pLabel,
            tag: tag
          });
        }
        if (hasSolid && gm.pts.length >= 3) {
          var bb = polyBBox(gm.pts);
          if (bb.w >= 1.5 && bb.h >= 1.5) {
            var area = polyArea(gm.pts);
            var isRect = tag === 'rect' || (gm.pts.length >= 4 && bb.w * bb.h > 0 && area / (bb.w * bb.h) >= 0.90);
            solids.push({
              P: gm.pts,
              bb: bb,
              isRect: isRect,
              part: parts,
              partStr: pLabel,
              tag: tag,
              fill: fillVal,
              alpha: effFillAlpha
            });
          }
        }
      }
    }
    return { lines: lines, solids: solids };
  }

  /* ---- Exact geometry helpers ported from film.js & fable.js ---- */
  function segHitsBox(x1, y1, x2, y2, rx0, ry0, rx1, ry1) {
    if (x1 > rx0 && x1 < rx1 && y1 > ry0 && y1 < ry1) return true;
    if (x2 > rx0 && x2 < rx1 && y2 > ry0 && y2 < ry1) return true;
    var dx = x2 - x1, dy = y2 - y1;
    if (dx === 0 && dy === 0) return false;
    var t0 = 0, t1 = 1;
    var p = [-dx, dx, -dy, dy];
    var q = [x1 - rx0, rx1 - x1, y1 - ry0, ry1 - y1];
    for (var i = 0; i < 4; i++) {
      if (p[i] === 0) {
        if (q[i] <= 0) return false;
      } else {
        var r = q[i] / p[i];
        if (p[i] < 0) { if (r > t0) t0 = r; }
        else { if (r < t1) t1 = r; }
      }
    }
    return t0 < t1;
  }

  function inPoly(P, x, y) {
    var c = false;
    for (var i = 0, j = P.length - 1; i < P.length; j = i++) {
      if ((P[i][1] > y) !== (P[j][1] > y) && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) {
        c = !c;
      }
    }
    return c;
  }

  function hit(p, q, pad) {
    return p.x + pad < q.x + q.w && q.x + pad < p.x + p.w && p.y + pad < q.y + q.h && q.y + pad < p.y + p.h;
  }

  function pointToBoxDist(px, py, bb) {
    var dx = px < bb.x ? bb.x - px : px > bb.x + bb.w ? px - (bb.x + bb.w) : 0;
    var dy = py < bb.y ? bb.y - py : py > bb.y + bb.h ? py - (bb.y + bb.h) : 0;
    return Math.hypot(dx, dy);
  }

  function pointToSegDist(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1;
    var l2 = dx * dx + dy * dy;
    if (l2 === 0) return Math.hypot(px - x1, py - y1);
    var t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function distBoxSeg(bb, x1, y1, x2, y2) {
    var rx0 = bb.x, ry0 = bb.y, rx1 = bb.x + bb.w, ry1 = bb.y + bb.h;
    if (segHitsBox(x1, y1, x2, y2, rx0, ry0, rx1, ry1)) return 0;
    var d = Math.min(
      pointToBoxDist(x1, y1, bb),
      pointToBoxDist(x2, y2, bb),
      pointToSegDist(rx0, ry0, x1, y1, x2, y2),
      pointToSegDist(rx1, ry0, x1, y1, x2, y2),
      pointToSegDist(rx1, ry1, x1, y1, x2, y2),
      pointToSegDist(rx0, ry1, x1, y1, x2, y2)
    );
    return d;
  }

  function distBoxPolyline(bb, P, closed) {
    var minD = Infinity;
    var n = P.length;
    if (n === 1) return pointToBoxDist(P[0][0], P[0][1], bb);
    var limit = closed ? n : n - 1;
    for (var i = 0; i < limit; i++) {
      var a = P[i];
      var b = P[(i + 1) % n];
      var d = distBoxSeg(bb, a[0], a[1], b[0], b[1]);
      if (d <= 0) return 0;
      if (d < minD) minD = d;
    }
    return minD;
  }

  function minDistBoxPolyBoundary(bb, P) {
    var minD = Infinity;
    for (var i = 0, j = P.length - 1; i < P.length; j = i++) {
      var d = distBoxSeg(bb, P[j][0], P[j][1], P[i][0], P[i][1]);
      if (d < minD) minD = d;
      if (minD <= 0) return 0;
    }
    return minD;
  }

  function boxHitsPoly(bb, P) {
    var rx0 = bb.x, ry0 = bb.y, rx1 = bb.x + bb.w, ry1 = bb.y + bb.h;
    var cx = rx0 + bb.w / 2, cy = ry0 + bb.h / 2;
    if (inPoly(P, cx, cy) || inPoly(P, rx0, ry0) || inPoly(P, rx1, ry0) || inPoly(P, rx1, ry1) || inPoly(P, rx0, ry1)) {
      return true;
    }
    var i, j;
    for (i = 0; i < P.length; i++) {
      if (P[i][0] > rx0 && P[i][0] < rx1 && P[i][1] > ry0 && P[i][1] < ry1) return true;
    }
    for (i = 0, j = P.length - 1; i < P.length; j = i++) {
      if (segHitsBox(P[j][0], P[j][1], P[i][0], P[i][1], rx0, ry0, rx1, ry1)) return true;
    }
    return false;
  }

  function distBoxPoly(bb, P) {
    if (boxHitsPoly(bb, P)) return 0;
    return distBoxPolyline(bb, P, true);
  }

  function isContainerPlate(t, so) {
    if (!samePart(t.part, so.part)) return false;
    var bb = t.bb;
    if (so.bb.w < bb.w + 10 || so.bb.h < bb.h + 10) return false;
    var x0 = bb.x, y0 = bb.y, x1 = bb.x + bb.w, y1 = bb.y + bb.h;
    if (!inPoly(so.P, x0, y0) || !inPoly(so.P, x1, y0) || !inPoly(so.P, x1, y1) || !inPoly(so.P, x0, y1)) {
      return false;
    }
    return minDistBoxPolyBoundary(bb, so.P) >= 6;
  }

  function strokeHitsBox(st, x0, y0, x1, y1) {
    var P = st.P;
    if (P.length === 1) return P[0][0] > x0 && P[0][0] < x1 && P[0][1] > y0 && P[0][1] < y1;
    for (var i = 1; i < P.length; i++) {
      if (segHitsBox(P[i - 1][0], P[i - 1][1], P[i][0], P[i][1], x0, y0, x1, y1)) return true;
    }
    return false;
  }

  /* Aimed pointer / tick exemption ported from film.js.
     A line only gets the pointer exemption when one of its actual ends lies inside the expanded zone
     and points directly toward the text box. */
  function pointsAt(st, bb, x0, y0, x1, y1) {
    var P = st.P, n = P.length, lo = -1, hi = -1, runs = 0, was = false;
    if (n < 2 || st.closed) return false;
    for (var qn = 1; qn < n; qn++) {
      var h = segHitsBox(P[qn - 1][0], P[qn - 1][1], P[qn][0], P[qn][1], x0, y0, x1, y1);
      if (h) {
        if (!was) runs++;
        if (lo < 0) lo = qn;
        hi = qn;
      }
      was = h;
    }
    if (runs !== 1) return false;
    function inZone(pt) {
      return pt[0] >= x0 && pt[0] <= x1 && pt[1] >= y0 && pt[1] <= y1;
    }
    function aimed(e, f) {
      if (!inZone(e)) return false;
      var dx = e[0] - f[0], dy = e[1] - f[1], l = Math.hypot(dx, dy);
      if (!l) return false;
      var far = (x1 - x0) + (y1 - y0);
      return segHitsBox(e[0], e[1], e[0] + (dx / l) * far, e[1] + (dy / l) * far, bb.x - 6, bb.y - 6, bb.x + bb.w + 6, bb.y + bb.h + 6);
    }
    return (lo === 1 && aimed(P[0], P[Math.min(n - 1, 3)])) || (hi === n - 1 && aimed(P[n - 1], P[Math.max(0, n - 4)]));
  }

  /* F.spill ported from fable.js */
  function spill(t, p) {
    if (!t || !p || !(t.w > 0 && t.h > 0 && p.w > 0 && p.h > 0)) return 0;
    if (!(p.h <= 4 * t.h || p.w <= 3 * t.w)) return 0;
    var tr = t.x + t.w, tb = t.y + t.h, pr = p.x + p.w, pb = p.y + p.h;
    var tol = Math.max(2, 0.04 * t.h), out = 0, ov, d;
    if (p.w >= t.h && p.y <= t.y + 0.15 * t.h && pb >= tb - 0.15 * t.h) {
      ov = Math.min(tr, pr) - Math.max(t.x, p.x);
      d = Math.max(p.x - t.x, tr - pr);
      if (ov > 0.5 * Math.min(t.w, p.w) && d > tol) out = Math.max(out, d);
    }
    if (p.h >= 0.5 * t.h && p.x <= t.x + 0.15 * t.w && pr >= tr - 0.15 * t.w) {
      ov = Math.min(tb, pb) - Math.max(t.y, p.y);
      d = Math.max(p.y - t.y, tb - pb);
      if (ov > 0.5 * Math.min(t.h, p.h) && d > tol) out = Math.max(out, d);
    }
    return Math.round(out * 10) / 10;
  }

  function roundBox(bb) {
    return [Math.round(bb.x), Math.round(bb.y), Math.round(bb.w), Math.round(bb.h)];
  }

  /* Detect 2D scatter plot axis pair and warn if w/h is outside [0.85, 1.85]. */
  function detectScatterAspect(lines) {
    var horiz = [], vert = [];
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i];
      if (ln.dashed || ln.closed || ln.P.length < 2) continue;
      var lnPart = ln.part || [];
      if (!lnPart.some(function (t) { return t === 'axes' || t === 'old'; })) continue;
      var p0 = ln.P[0], p1 = ln.P[ln.P.length - 1];
      var dx = Math.abs(p1[0] - p0[0]), dy = Math.abs(p1[1] - p0[1]);
      if (dy < 8 && dx >= 180) {
        var leftX = Math.min(p0[0], p1[0]), rightX = Math.max(p0[0], p1[0]);
        horiz.push({ x0: leftX, x1: rightX, y: (p0[1] + p1[1]) / 2, len: dx, partStr: ln.partStr });
      } else if (dx < 8 && dy >= 180) {
        var topY = Math.min(p0[1], p1[1]), botY = Math.max(p0[1], p1[1]);
        vert.push({ x: (p0[0] + p1[0]) / 2, y0: topY, y1: botY, len: dy, partStr: ln.partStr });
      }
    }
    var best = null;
    for (var h = 0; h < horiz.length; h++) {
      for (var v = 0; v < vert.length; v++) {
        var hx = horiz[h], vx = vert[v];
        if (Math.abs(hx.x0 - vx.x) <= 24 && Math.abs(hx.y - vx.y1) <= 24) {
          var overX = Math.max(0, vx.x - hx.x0);
          var overY = Math.max(0, vx.y1 - hx.y);
          var plotW = Math.max(1, (hx.x1 - vx.x) - overX);
          var plotH = Math.max(1, (hx.y - vx.y0) - overY);
          if (overX <= 3 && overY <= 3) {
            plotW = hx.x1 - vx.x;
            plotH = hx.y - vx.y0;
          }
          var ratio = plotW / plotH;
          if (!best || plotW * plotH > best.area) {
            best = { w: Math.round(plotW), h: Math.round(plotH), ratio: Math.round(ratio * 1000) / 1000, area: plotW * plotH };
          }
        }
      }
    }
    return best;
  }

  function normTextEntry(t) {
    var pt = Array.isArray(t.part) ? t.part : (t.part ? String(t.part).trim().split(/\s+/).filter(Boolean) : []);
    return {
      str: t.str != null ? String(t.str) : '',
      bb: t.bb,
      size: t.size || (t.bb ? t.bb.h : 18),
      math: !!t.math,
      part: pt,
      partStr: t.partStr || partLabel(pt),
      fill: t.fill || '',
      stroke: t.stroke || '',
      hasStroke: !!t.hasStroke,
      opacity: t.opacity == null ? 1 : t.opacity,
      ancestorOpacity: t.ancestorOpacity == null ? 1 : t.ancestorOpacity
    };
  }

  function normLineEntry(ln) {
    var pt = Array.isArray(ln.part) ? ln.part : (ln.part ? String(ln.part).trim().split(/\s+/).filter(Boolean) : []);
    return {
      P: ln.P || [],
      hw: ln.hw || 0,
      dashed: !!ln.dashed,
      closed: !!ln.closed,
      part: pt,
      partStr: ln.partStr || partLabel(pt),
      tag: ln.tag || 'path'
    };
  }

  function normSolidEntry(so) {
    var pt = Array.isArray(so.part) ? so.part : (so.part ? String(so.part).trim().split(/\s+/).filter(Boolean) : []);
    var bb = so.bb || (so.P && so.P.length ? polyBBox(so.P) : { x: 0, y: 0, w: 0, h: 0 });
    return {
      P: so.P || [],
      bb: bb,
      isRect: !!so.isRect,
      part: pt,
      partStr: so.partStr || partLabel(pt),
      tag: so.tag || 'rect',
      fill: so.fill || '',
      alpha: so.alpha == null ? 1 : so.alpha
    };
  }

  /* Pure JS geometry + contrast audit (no DOM required). */
  function auditGeometry(geom, opts) {
    opts = opts || {};
    var strictNearLine = !!opts.strictNearLine;
    var strictNearFigure = !!opts.strictNearFigure;
    var strictAspect = !!opts.strictAspect;
    var vb = geom.viewBox || { x: 0, y: 0, w: 1000, h: 760 };
    var paperBg = opts.paperBg || geom.paperBg || '#EFE4CC';
    var texts = (geom.texts || []).map(normTextEntry);
    var lines = (geom.lines || []).map(normLineEntry);
    var solids = (geom.solids || []).map(normSolidEntry);
    var issues = [];

    for (var i = 0; i < texts.length; i++) {
      var t = texts[i];
      var bb = t.bb;
      if (!bb) continue;
      var rb = roundBox(bb);

      /* 1. cutText: visible text clipped outside the SVG viewBox */
      var edges = [];
      var over = 0;
      if (bb.x < vb.x - 0.5) { edges.push('left'); over = Math.max(over, vb.x - bb.x); }
      if (bb.y < vb.y - 0.5) { edges.push('top'); over = Math.max(over, vb.y - bb.y); }
      if (bb.x + bb.w > vb.x + vb.w + 0.5) { edges.push('right'); over = Math.max(over, bb.x + bb.w - (vb.x + vb.w)); }
      if (bb.y + bb.h > vb.y + vb.h + 0.5) { edges.push('bottom'); over = Math.max(over, bb.y + bb.h - (vb.y + vb.h)); }
      if (edges.length) {
        issues.push({
          rule: 'cutText',
          severity: 'fail',
          text: t.str,
          part: t.partStr,
          edges: edges,
          over: Math.round(over * 10) / 10,
          box: rb
        });
      }

      /* 2. textOverlap: two visible text boxes overlap > 2 SVG units */
      for (var j = i + 1; j < texts.length; j++) {
        var u = texts[j];
        if (!u.bb) continue;
        if (hit(bb, u.bb, 2)) {
          issues.push({
            rule: 'textOverlap',
            severity: 'fail',
            text: t.str,
            other: u.str,
            part: t.partStr,
            otherPart: u.partStr,
            box: rb,
            otherBox: roundBox(u.bb)
          });
        }
      }

      /* 3. textOnFigure & textNearFigure & textSpill against solid filled shapes */
      var reportedOnFig = {};
      var effBg = paperBg;
      for (var s = 0; s < solids.length; s++) {
        var so = solids[s];
        if (isContainerPlate(t, so)) {
          if (so.fill && parseColor(so.fill)) {
            effBg = blendOver(so.fill, effBg, so.alpha);
          }
          continue;
        }
        var mrg = bb.w > 4 && bb.h > 4 ? 1 : 0;
        var innerFig = { x: bb.x + mrg, y: bb.y + mrg, w: bb.w - 2 * mrg, h: bb.h - 2 * mrg };
        if (boxHitsPoly(innerFig, so.P)) {
          if (!reportedOnFig[so.partStr]) {
            reportedOnFig[so.partStr] = true;
            issues.push({
              rule: 'textOnFigure',
              severity: 'fail',
              text: t.str,
              figure: so.partStr,
              part: t.partStr,
              box: rb
            });
          }
        } else {
          var figGap = distBoxPoly(bb, so.P);
          if (figGap > 0 && figGap < 8) {
            if (!reportedOnFig[so.partStr + ':near']) {
              reportedOnFig[so.partStr + ':near'] = true;
              issues.push({
                rule: 'textNearFigure',
                severity: strictNearFigure ? 'fail' : 'warn',
                text: t.str,
                figure: so.partStr,
                part: t.partStr,
                gap: Math.round(figGap * 10) / 10,
                limit: 8,
                box: rb
              });
            }
          }
        }

        /* textSpill: word passes edge of its own rectangular plate */
        if (so.isRect && samePart(t.part, so.part)) {
          var sp = spill(bb, so.bb);
          if (sp > 0) {
            issues.push({
              rule: 'textSpill',
              severity: 'fail',
              text: t.str,
              figure: so.partStr,
              over: sp,
              box: rb
            });
          }
        }
      }

      /* 4. lowContrast: pink text banned; WCAG >= 4.5 normal, >= 3.0 large (>= 24) */
      if (!t.math && !/^[⋯…·]$/.test(t.str.trim())) {
        var paintCol = isVisibleColor(t.fill) ? t.fill : (t.hasStroke ? t.stroke : '');
        if (isPinkColor(paintCol)) {
          issues.push({
            rule: 'lowContrast',
            severity: 'fail',
            reason: 'pinkText',
            text: t.str,
            part: t.partStr,
            ratio: Math.round(contrastRatio(paintCol, effBg) * 100) / 100,
            fg: paintCol,
            box: rb
          });
        } else if (t.ancestorOpacity >= 0.75 && paintCol && parseColor(paintCol)) {
          var effFg = blendOver(paintCol, effBg, t.opacity);
          var cr = contrastRatio(effFg, effBg);
          var threshold = t.size >= 24 ? 3.0 : 4.5;
          if (cr < threshold) {
            issues.push({
              rule: 'lowContrast',
              severity: 'fail',
              reason: 'wcag',
              text: t.str,
              part: t.partStr,
              ratio: Math.round(cr * 100) / 100,
              threshold: threshold,
              fg: paintCol,
              opacity: Math.round(t.opacity * 100) / 100,
              box: rb
            });
          }
        }
      }

      /* 5. textOnLine & textNearLine against stroked geometry */
      var ix = Math.min(1, bb.w * 0.1);
      var iy = t.math ? Math.max(1, Math.min(4, bb.h * 0.1)) : Math.min(1, bb.h * 0.1);
      var inner = { x: bb.x + ix, y: bb.y + iy, w: bb.w - 2 * ix, h: bb.h - 2 * iy };
      var lineGap = Math.max(7, Math.min(18, bb.h * 0.22));
      var my = t.math ? iy : 0;
      var reportedOnLine = {};
      var bestNear = null;

      if (inner.w > 0 && inner.h > 0) {
        for (var k = 0; k < lines.length; k++) {
          var ln = lines[k];
          var hw = ln.hw || 0;
          /* Allow text framed cleanly inside its own closed ring/box */
          if (ln.closed && samePart(t.part, ln.part)) {
            var tcx = bb.x + bb.w / 2, tcy = bb.y + bb.h / 2;
            if (inPoly(ln.P, tcx, tcy) && minDistBoxPolyBoundary(bb, ln.P) - hw >= 6) continue;
          }
          if (strokeHitsBox(ln, inner.x - hw, inner.y - hw, inner.x + inner.w + hw, inner.y + inner.h + hw)) {
            if (!reportedOnLine[ln.partStr]) {
              reportedOnLine[ln.partStr] = true;
              issues.push({
                rule: 'textOnLine',
                severity: 'fail',
                text: t.str,
                line: ln.partStr,
                dashed: ln.dashed,
                part: t.partStr,
                box: rb
              });
            }
          } else if (!reportedOnLine[ln.partStr]) {
            var e = lineGap + hw;
            var ex0 = bb.x - e, ey0 = bb.y + my - e, ex1 = bb.x + bb.w + e, ey1 = bb.y + bb.h - my + e;
            if (strokeHitsBox(ln, ex0, ey0, ex1, ey1) && !pointsAt(ln, bb, ex0, ey0, ex1, ey1)) {
              var rawD = distBoxPolyline({ x: bb.x, y: bb.y + my, w: bb.w, h: Math.max(1, bb.h - 2 * my) }, ln.P, ln.closed);
              var clearGap = Math.max(0, rawD - hw);
              if (clearGap < lineGap && (!bestNear || clearGap < bestNear.gap)) {
                bestNear = {
                  rule: 'textNearLine',
                  severity: strictNearLine ? 'fail' : 'warn',
                  text: t.str,
                  line: ln.partStr,
                  part: t.partStr,
                  gap: Math.round(clearGap * 10) / 10,
                  limit: Math.round(lineGap * 10) / 10,
                  box: rb
                };
              }
            }
          }
        }
      }
      if (bestNear && !reportedOnLine[bestNear.line]) {
        issues.push(bestNear);
      }
    }

    /* 6. aspectRatio for 2D scatter plots */
    var asp = detectScatterAspect(lines);
    if (asp && (asp.ratio < 0.85 || asp.ratio > 1.85)) {
      issues.push({
        rule: 'aspectRatio',
        severity: strictAspect ? 'fail' : 'warn',
        ratio: asp.ratio,
        w: asp.w,
        h: asp.h,
        expected: '0.85..1.85'
      });
    }

    var fails = issues.filter(function (x) { return x.severity === 'fail'; });
    var warns = issues.filter(function (x) { return x.severity === 'warn'; });
    return {
      ok: fails.length === 0,
      viewBox: vb,
      counts: { texts: texts.length, lines: lines.length, solids: solids.length },
      fails: fails,
      warns: warns,
      issues: issues
    };
  }

  function auditSvg(svg, opts) {
    opts = opts || {};
    var vb = getViewBox(svg);
    var rootCtm = null;
    try { rootCtm = svg.getScreenCTM(); } catch (e) {}

    var paperBg = opts.paperBg;
    if (!paperBg && typeof getComputedStyle === 'function' && typeof document !== 'undefined') {
      paperBg = getComputedStyle(document.documentElement).getPropertyValue('--paper').trim();
    }

    var texts = extractTexts(svg, vb, rootCtm);
    var geom = extractGeometry(svg, rootCtm);
    return auditGeometry({
      viewBox: vb,
      texts: texts,
      lines: geom.lines,
      solids: geom.solids,
      paperBg: paperBg || '#EFE4CC'
    }, opts);
  }

  function auditAll(rootEl, opts) {
    rootEl = rootEl || (typeof document !== 'undefined' ? document : null);
    if (!rootEl) return { ok: true, results: [], failCount: 0, warnCount: 0 };
    var svgs = rootEl.querySelectorAll('.bk-fig svg, svg[viewBox]');
    var seen = [];
    var results = [];
    var failCount = 0;
    var warnCount = 0;

    for (var i = 0; i < svgs.length; i++) {
      var svg = svgs[i];
      if (seen.indexOf(svg) >= 0) continue;
      seen.push(svg);
      if (svg.classList && svg.classList.contains('regmark')) continue;
      var vb = getViewBox(svg);
      if (svg.getAttribute('aria-hidden') === 'true' && vb.w <= 60) continue;
      var figHost = svg.closest ? svg.closest('.bk-fig') : null;
      var figId = (figHost && figHost.getAttribute('data-fig-id')) || svg.id || ('svg#' + i);
      var r = auditSvg(svg, opts);
      failCount += r.fails.length;
      warnCount += r.warns.length;
      results.push({
        id: figId,
        ok: r.ok,
        counts: r.counts,
        fails: r.fails,
        warns: r.warns,
        issues: r.issues
      });
    }

    return {
      ok: failCount === 0,
      failCount: failCount,
      warnCount: warnCount,
      results: results
    };
  }

  return {
    auditGeometry: auditGeometry,
    auditSvg: auditSvg,
    auditAll: auditAll,
    contrastRatio: contrastRatio,
    parseColor: parseColor,
    isPinkColor: isPinkColor,
    _geo: {
      segHitsBox: segHitsBox,
      inPoly: inPoly,
      boxHitsPoly: boxHitsPoly,
      distBoxPoly: distBoxPoly,
      distBoxPolyline: distBoxPolyline,
      spill: spill,
      contrastRatio: contrastRatio,
      parseColor: parseColor,
      isPinkColor: isPinkColor
    }
  };
});
