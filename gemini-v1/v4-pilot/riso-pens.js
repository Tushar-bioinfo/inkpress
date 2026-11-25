// V4 pilot (page-local, shared by pen-lab.html and screening-pilot.html): hand pens, the locked riso
// plate shadow, and a pass that re-strokes a rendered engine frame with a chosen pen.
// Seeded (mulberry32), no Math.random, no SVG filters.
//   RisoPens.draw(fam, variant, pts, o)  -> SVG string. o: { w, c, closed, exact, seed, op, overshoot, paper }
//   RisoPens.plateShadow(dIn, dOut, b, seed, pal, cutW) -> { def, body }  (one rule: 12 px down-right)
//   RisoPens.cell(pts, hue, pal, o) -> { def, body }  (crayon fill + soft 4B pencil outline for small bodies)
//   RisoPens.blobPts(cx, cy, r, seed, n) -> pts array (hand-wobbled closed contour)
//   RisoPens.restroke(svg, fam, variant, pal) -> count of engine strokes replaced
(function () {
  'use strict';

  function rng(seed) {
    var a = seed >>> 0 || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function f(v) { return Math.round(v * 10) / 10; }
  function hex2rgb(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mixHex(a, b, t) {
    var A = hex2rgb(a), B = hex2rgb(b);
    return '#' + A.map(function (v, i) { return Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0'); }).join('');
  }
  function smooth(e0, e1, x) { var t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }
  function noiseFn(seed) {
    var R = rng(seed), p = [R() * 6.28, R() * 6.28, R() * 6.28];
    return function (s, wl) {
      wl = wl || 90;
      return 0.6 * Math.sin(s / wl * 6.28 + p[0]) + 0.3 * Math.sin(s / (wl * 0.41) * 6.28 + p[1]) + 0.1 * Math.sin(s / (wl * 0.14) * 6.28 + p[2]);
    };
  }
  function resample(pts, step, closed) {
    var out = [], n = pts.length, segs = closed ? n : n - 1;
    for (var i = 0; i < segs; i++) {
      var p = pts[i], q = pts[(i + 1) % n];
      var L = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.max(1, Math.round(L / step));
      for (var j = 0; j < k; j++) out.push([p[0] + (q[0] - p[0]) * j / k, p[1] + (q[1] - p[1]) * j / k]);
    }
    if (!closed) out.push(pts[n - 1]);
    return out;
  }
  function arcLen(pts) { var s = [0]; for (var i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return s; }
  function normals(pts) {
    return pts.map(function (p, i) {
      var a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      var tx = b[0] - a[0], ty = b[1] - a[1], L = Math.hypot(tx, ty) || 1;
      return [-ty / L, tx / L];
    });
  }
  function displace(pts, amp, seed) {
    if (!amp) return pts.slice();
    var N = noiseFn(seed), s = arcLen(pts), nm = normals(pts);
    return pts.map(function (p, i) { var d = amp * N(s[i]); return [p[0] + nm[i][0] * d, p[1] + nm[i][1] * d]; });
  }
  function pathD(pts, closed) { return 'M' + pts.map(function (p) { return f(p[0]) + ' ' + f(p[1]); }).join('L') + (closed ? 'Z' : ''); }
  // Closed shapes are drawn as an open stroke that runs past its start (a pen lift), so the line has ends.
  function openLoop(pts, overlapPx, startFrac) {
    var n = pts.length, k0 = Math.floor((startFrac || 0) * n) % n, out = [];
    for (var i = 0; i < n; i++) out.push(pts[(k0 + i) % n]);
    var s = arcLen(out), step = s[s.length - 1] / n || 3, extra = Math.round(overlapPx / step);
    for (var j = 0; j < extra; j++) out.push(pts[(k0 + j) % n]);
    return out;
  }
  // Extend an open polyline by d px at both ends (a sketched line overshoots its corners).
  function extendEnds(pts, d) {
    if (pts.length < 2 || !d) return pts;
    var a = pts[0], b = pts[1], y = pts[pts.length - 1], z = pts[pts.length - 2];
    var la = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, lz = Math.hypot(y[0] - z[0], y[1] - z[1]) || 1;
    return [[a[0] + (a[0] - b[0]) / la * d, a[1] + (a[1] - b[1]) / la * d]].concat(pts, [[y[0] + (y[0] - z[0]) / lz * d, y[1] + (y[1] - z[1]) / lz * d]]);
  }
  function ribbon(pts, hwFn) {
    var nm = normals(pts), s = arcLen(pts), L = s[s.length - 1] || 1, left = [], right = [];
    pts.forEach(function (p, i) {
      var hw = hwFn(s[i] / L, s[i], i);
      left.push([p[0] + nm[i][0] * hw[0], p[1] + nm[i][1] * hw[0]]);
      right.push([p[0] - nm[i][0] * hw[1], p[1] - nm[i][1] * hw[1]]);
    });
    return pathD(left.concat(right.reverse()), true);
  }
  function dashSeq(R, L, dLo, dHi, gLo, gHi) {
    var seq = [], s = 0;
    while (s < L + 40) { var d = dLo + R() * (dHi - dLo), g = gLo + R() * (gHi - gLo); seq.push(f(d), f(g)); s += d + g; }
    return seq.join(' ');
  }
  // A drawn line as a bundle of thin dashed hairlines across its width: the dash gaps are where the
  // pigment skipped the paper tooth. Edge strands break more (edge > 1) and are lighter.
  function strands(p, o, R, s, color) {
    var nm = normals(p), L = arcLen(p).pop(), out = '', sw = Math.max(0.8, 2 * s.hw / s.n * (s.sw || 0.7) * 1.6);
    for (var j = 0; j < s.n; j++) {
      var u = s.n === 1 ? 0 : -1 + 2 * (j + 0.5) / s.n, off = u * s.hw + (R() - 0.5) * 0.5, e = Math.abs(u);
      var q = displace(p.map(function (v, i) { return [v[0] + nm[i][0] * off, v[1] + nm[i][1] * off]; }), s.amp, o.seed + 100 + j);
      var g = 1 + ((s.edge || 1) - 1) * e;
      var op = s.op * (o.op == null ? 1 : o.op) * (1 - 0.45 * e) * (0.85 + 0.15 * R());
      out += '<path d="' + pathD(q, false) + '" stroke-opacity="' + op.toFixed(2) + '" stroke-width="' + f(sw * (1 - 0.25 * e))
        + '" stroke-dasharray="' + dashSeq(R, L, s.dash[0] / g, s.dash[1] / g, s.gap[0] * g, s.gap[1] * g) + '" stroke-dashoffset="' + f(R() * 30) + '"/>';
    }
    return '<g fill="none" stroke="' + (color || o.c) + '" stroke-linecap="round" stroke-linejoin="round">' + out + '</g>';
  }

  // ---------- pen families and variants ----------
  var VARIANTS = {
    sketch: {
      base: { name: 'SKETCH · AS SHOWN', sub: '2 passes · overshoot', passes: [[1, 1], [-1, 0.75]], shift: 0.8, body: 1.3, n: 4, hw: 0.4, sw: 0.9, dash: [10, 60], gap: [0.6, 2.2], edge: 1.4, over: 9, loop: [6, 16] },
      hb: { name: 'FINE HB', sub: 'thin · light · tight passes', passes: [[1, 0.95], [-1, 0.55]], shift: 0.45, body: 1.0, n: 3, hw: 0.3, sw: 0.85, dash: [14, 70], gap: [0.5, 1.8], edge: 1.3, over: 6, loop: [4, 10] },
      loose: { name: 'LOOSE SKETCH', sub: '3 passes · wide overshoot', passes: [[1, 1], [-1, 0.7], [0.4, 0.45]], shift: 1.5, body: 1.9, n: 3, hw: 0.34, sw: 0.9, dash: [12, 60], gap: [0.6, 2.4], edge: 1.4, over: 15, loop: [14, 30] },
      soft: { name: 'SOFT 4B', sub: 'dark · broad · heavy grain', passes: [[1, 1], [-1, 0.85]], shift: 0.6, body: 1.2, n: 6, hw: 0.55, sw: 1.0, dash: [3, 24], gap: [0.7, 2.6], edge: 2.2, over: 7, loop: [5, 12] },
    },
    brush: {
      base: { name: 'BRUSH · AS SHOWN', sub: 'tapered · pressure', hw: 0.62, min: 0.22, tIn: 0.12, tOut: 0.2, press: 0.16, pwl: 140, over: 7, loop: 8 },
      fine: { name: 'FINE LINER', sub: 'thin · short taper · steady', hw: 0.44, min: 0.4, tIn: 0.05, tOut: 0.08, press: 0.08, pwl: 200, over: 3, loop: 4 },
      bold: { name: 'INK BRUSH', sub: 'nib swell · long taper', hw: 0.9, min: 0.12, tIn: 0.2, tOut: 0.3, press: 0.3, pwl: 90, over: 10, loop: 14, nib: 0.6 },
      dry: { name: 'DRY BRUSH', sub: 'bristle streaks · broken tail', hw: 0.72, min: 0.2, tIn: 0.1, tOut: 0.25, press: 0.25, pwl: 120, over: 8, loop: 10, dry: true },
    },
    felt: { base: { name: 'FELT (NOW)', sub: 'smooth wobble · even width' } },
    colour: { base: { name: 'COLOURED PENCIL', sub: 'one pass · paper tooth shows' } },
    crayon: { base: { name: 'WAX CRAYON', sub: 'broad · waxy core · rough edge' } },
  };

  var FAMS = {
    felt: function (pts, o) {
      var p = resample(pts, 4, o.closed);
      p = displace(p, o.exact ? 0 : 1.4, o.seed);
      if (o.closed) p = openLoop(p, 6, 0.1);
      return '<path d="' + pathD(p, false) + '" fill="none" stroke="' + o.c + '" stroke-opacity="' + (o.op == null ? 1 : o.op) + '" stroke-width="' + f(o.w) + '" stroke-linecap="round" stroke-linejoin="round"/>';
    },
    sketch: function (pts, o, v) {
      var R = rng(o.seed + 7), out = '', p0 = resample(pts, 3, o.closed);
      v.passes.forEach(function (ps, k) {
        var p = displace(p0, o.exact ? 0.3 : v.body, o.seed + k * 13);
        if (o.closed) p = openLoop(p, v.loop[0] + R() * (v.loop[1] - v.loop[0]), k ? 0.45 + R() * 0.3 : R() * 0.3);
        else p = extendEnds(p, o.overshoot != null ? o.overshoot : (o.exact ? Math.min(4, v.over * 0.35) : v.over));
        var nm = normals(p), sh = ps[0] * (o.exact ? v.shift * 0.45 : v.shift);
        p = p.map(function (q, i) { return [q[0] + nm[i][0] * sh, q[1] + nm[i][1] * sh]; });
        out += strands(p, o, R, { n: v.n, hw: o.w * v.hw, sw: v.sw, op: ps[1], dash: v.dash, gap: v.gap, amp: 0.35, edge: v.edge });
      });
      return out;
    },
    colour: function (pts, o) {
      var R = rng(o.seed + 3), p = resample(pts, 3, o.closed);
      p = displace(p, o.exact ? 0 : 1.1, o.seed);
      if (o.closed) p = openLoop(p, 10, R()); else p = extendEnds(p, o.overshoot != null ? o.overshoot : (o.exact ? 2 : 5));
      return strands(p, o, R, { n: 5, hw: o.w * 0.52, sw: 0.95, op: 1, dash: [4, 26], gap: [0.6, 2.2], amp: 0.45, edge: 1.8 });
    },
    crayon: function (pts, o) {
      var R = rng(o.seed + 5), p = resample(pts, 2.5, o.closed);
      p = displace(p, o.exact ? 0 : 1.2, o.seed);
      if (o.closed) p = openLoop(p, 8, R()); else p = extendEnds(p, o.overshoot != null ? o.overshoot : (o.exact ? 1 : 3));
      var core = '<path d="' + pathD(p, false) + '" fill="none" stroke="' + o.c + '" stroke-opacity="' + f(0.7 * (o.op == null ? 1 : o.op) * 100) / 100
        + '" stroke-width="' + f(o.w * 0.55) + '" stroke-linecap="round" stroke-linejoin="round"/>';
      return core + strands(p, o, R, { n: 7, hw: o.w * 0.64, sw: 0.85, op: 0.95, dash: [2, 14], gap: [0.8, 3.6], amp: 0.6, edge: 2.4 });
    },
    brush: function (pts, o, v) {
      var N = noiseFn(o.seed + 11), R = rng(o.seed + 19);
      var p = resample(pts, 2.5, o.closed);
      p = displace(p, o.exact ? 0 : 1.0, o.seed);
      if (o.closed) p = openLoop(p, v.loop * 2, 0.15 + R() * 0.2); else p = extendEnds(p, o.overshoot != null ? o.overshoot : (o.exact ? 2 : v.over));
      var hw = o.w * v.hw, nm = v.nib ? normals(p) : null;
      var body = ribbon(p, function (t, s, i) {
        var taper = Math.pow(Math.max(0, Math.min(1, t / v.tIn, (1 - t) / v.tOut)), 0.7);
        var a = hw * (v.min + (1 - v.min) * taper) * (1 + v.press * N(s, v.pwl));
        // Nib: strokes running along the 45 deg nib are thin, across it are thick.
        if (nm) a *= (1 - v.nib) + v.nib * 1.35 * Math.abs(nm[i][0] * 0.7071 - nm[i][1] * 0.7071);
        return [Math.max(0.35, a), Math.max(0.35, a)];
      });
      var out = '<path d="' + body + '" fill="' + o.c + '" fill-opacity="' + (o.op == null ? 1 : o.op) + '"/>';
      if (v.dry && hw > 1.2) {
        // Bristle streaks: paper-coloured gaps running along the stroke, more of them toward the tail.
        var L = arcLen(p).pop();
        out += strands(p, o, R, { n: 4, hw: hw * 0.7, sw: 0.35, op: 0.6, dash: [2, 11], gap: [9, 38], amp: 0.5, edge: 1.4 }, o.paper || '#F4ECDD');
      }
      return out;
    },
  };

  function draw(fam, variant, pts, o) {
    var vs = VARIANTS[fam] || VARIANTS.felt, v = vs[variant] || vs.base;
    return FAMS[fam] ? FAMS[fam](pts, o, v) : FAMS.felt(pts, o);
  }

  // ---------- the locked shadow: riso plate ----------
  // One rule for every body: light from the top-left, the body's own outline shifted 12 px down-right,
  // minus the body itself (cut at the outline). Filled with the 2nd ink (c4) as a flat plate + crayon grain.
  var SH_OFF = 12, shUid = 0;
  function plateShadow(dIn, dOut, b, seed, pal, cutW) {
    var R = rng(seed), id = 'rp' + (shUid++) + '_' + seed, s = '', n = Math.round((b.x1 - b.x0) * (b.y1 - b.y0) / 40);
    for (var i = 0; i < n; i++) {
      var x = b.x0 + R() * (b.x1 - b.x0), y = b.y0 + R() * (b.y1 - b.y0), L = 10 + R() * 26, a = (-9 + (R() - 0.5) * 7) * Math.PI / 180;
      s += '<path d="M' + f(x) + ' ' + f(y) + 'L' + f(x + Math.cos(a) * L) + ' ' + f(y + Math.sin(a) * L) + '" stroke="' + (R() < 0.5 ? pal.paper : pal.c4)
        + '" stroke-opacity="' + (0.12 + R() * 0.2).toFixed(2) + '" stroke-width="' + f(1.2 + R() * 1.2) + '"/>';
    }
    var def = '<mask id="' + id + '" maskUnits="userSpaceOnUse" x="0" y="0" width="1920" height="1080"><path d="' + dOut + '" fill="#fff"/>'
      + '<path d="' + dIn + '" fill="#000" stroke="#000" stroke-width="' + (cutW || 4) + '" stroke-linejoin="round"/></mask>';
    var body = '<g mask="url(#' + id + ')" data-riso="plate"><rect x="' + f(b.x0 - 4) + '" y="' + f(b.y0 - 4) + '" width="' + f(b.x1 - b.x0 + 8) + '" height="' + f(b.y1 - b.y0 + 8)
      + '" fill="' + pal.c4 + '" fill-opacity="0.30"/><g fill="none" stroke-linecap="round">' + s + '</g></g>';
    return { def: def, body: body };
  }
  function rrectD(x, y, w, h, r) {
    return 'M' + f(x + r) + ' ' + f(y) + 'H' + f(x + w - r) + 'Q' + f(x + w) + ' ' + f(y) + ' ' + f(x + w) + ' ' + f(y + r) + 'V' + f(y + h - r)
      + 'Q' + f(x + w) + ' ' + f(y + h) + ' ' + f(x + w - r) + ' ' + f(y + h) + 'H' + f(x + r) + 'Q' + f(x) + ' ' + f(y + h) + ' ' + f(x) + ' ' + f(y + h - r)
      + 'V' + f(y + r) + 'Q' + f(x) + ' ' + f(y) + ' ' + f(x + r) + ' ' + f(y) + 'Z';
  }
  function boxShadow(box, seed, pal) {
    var dIn = rrectD(box.x, box.y, box.w, box.h, 6), dOut = rrectD(box.x + SH_OFF, box.y + SH_OFF, box.w, box.h, 6);
    return plateShadow(dIn, dOut, { x0: box.x + SH_OFF, y0: box.y + SH_OFF, x1: box.x + box.w + SH_OFF, y1: box.y + box.h + SH_OFF }, seed, pal, 5);
  }

  // ---------- re-stroke a rendered engine frame ----------
  // Every engine stroke (fill none, a solid colour, width >= 1.6) is sampled along its length and drawn again
  // with the pen. Closed strokes are bodies (full hand wobble); open strokes are data lines (curves, axes,
  // ticks, guides): the pen adds texture only and never moves them. Dashes are re-cut and drawn one by one.
  function samplePath(el, step) {
    var d = el.getAttribute('d') || '';
    if (/[a-z]/.test(d.replace(/e-?\d/g, ''))) return null; // relative commands: leave as is
    var subs = d.split(/(?=M)/).filter(function (x) { return x.trim(); });
    var NS = 'http://www.w3.org/2000/svg', tmp = document.createElementNS(NS, 'path'), out = [];
    subs.forEach(function (sd) {
      tmp.setAttribute('d', sd);
      var L = tmp.getTotalLength();
      if (!(L > 4)) return;
      var n = Math.max(2, Math.ceil(L / step)), pts = [];
      for (var i = 0; i <= n; i++) { var q = tmp.getPointAtLength(L * i / n); pts.push([q.x, q.y]); }
      var closed = /Z\s*$/i.test(sd) || Math.hypot(pts[0][0] - pts[n][0], pts[0][1] - pts[n][1]) < 2.5;
      if (closed) pts.pop();
      out.push({ pts: pts, closed: closed, len: L });
    });
    return out;
  }
  function cutDashes(pts, dash) {
    var arr = dash.split(/[\s,]+/).map(Number).filter(function (x) { return x > 0; });
    if (!arr.length) return [pts];
    if (arr.length % 2) arr = arr.concat(arr);
    var res = [], cur = [], k = 0, left = arr[0], on = true;
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = 0;
      if (on && !cur.length) cur.push(a);
      while (L - t > left) {
        t += left;
        var p = [a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L];
        if (on) { cur.push(p); if (cur.length > 1) res.push(cur); cur = []; } else cur = [p];
        on = !on; k = (k + 1) % arr.length; left = arr[k];
      }
      left -= (L - t);
      if (on) cur.push(b);
    }
    if (on && cur.length > 1) res.push(cur);
    return res;
  }
  function restroke(svg, fam, variant, pal) {
    var NS = 'http://www.w3.org/2000/svg', n = 0, step = fam === 'brush' ? 2.5 : 3;
    var list = Array.prototype.slice.call(svg.querySelectorAll('path'));
    list.forEach(function (el, idx) {
      if (el.closest('defs, pattern, mask, clipPath, [data-riso], [data-pen]')) return;
      var fl = el.getAttribute('fill'), st = el.getAttribute('stroke'), w = parseFloat(el.getAttribute('stroke-width') || '0');
      if (fl !== 'none' || !st || st === 'none' || /^url/.test(st) || !(w >= 1.0)) return;
      var subs = samplePath(el, step);
      if (!subs || !subs.length) return;
      var op = el.getAttribute('stroke-opacity'), dash = el.getAttribute('stroke-dasharray');
      var html = '';
      subs.forEach(function (sp, j) {
        var seed = 1000 + idx * 17 + j * 5;
        var o = { w: w, c: st, closed: sp.closed, exact: !sp.closed, seed: seed, op: op != null ? parseFloat(op) : 1, paper: pal.paper };
        if (dash && dash !== 'none') {
          cutDashes(sp.closed ? sp.pts.concat([sp.pts[0]]) : sp.pts, dash).forEach(function (seg, m) {
            html += draw(fam, variant, seg, Object.assign({}, o, { closed: false, exact: true, overshoot: 0, seed: seed + m }));
          });
        } else {
          html += draw(fam, variant, sp.pts, o);
        }
      });
      var g = document.createElementNS(NS, 'g');
      g.setAttribute('data-pen', fam);
      if (el.getAttribute('transform')) g.setAttribute('transform', el.getAttribute('transform'));
      if (el.getAttribute('opacity')) g.setAttribute('opacity', el.getAttribute('opacity'));
      g.innerHTML = html;
      el.replaceWith(g);
      n++;
    });
    return n;
  }

  // ---------- small bodies: crayon colouring-in + soft 4B pencil outline ----------
  // Never emit flat digital fills + hairline strokes for cells, nuclei, pips, dots or particles.
  var cellUid = 0;
  function blobPts(cx, cy, r, seed, n) {
    var R = rng(seed || 101), k = n || 10, ph = R() * 6.2832, ph2 = R() * 6.2832;
    var amp = 0.08 + R() * 0.08, out = [];
    for (var i = 0; i < k; i++) {
      var a = i / k * 6.2832 + ph;
      var rr = r * (1 + amp * Math.sin(2 * a + ph) + 0.05 * Math.sin(3 * a + ph2));
      out.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
    }
    return out;
  }
  function cell(pts, hue, pal, o) {
    if (!pts || pts.length < 3) return { def: '', body: '' };
    o = o || {};
    var k = o.k || 1, seed = o.seed || (101 + (++cellUid) * 7), R = rng(seed);
    var paper = o.paper || pal.paper;
    if (o.hollow) {
      var hd = pathD(pts, true);
      var hb = '<path d="' + hd + '" fill="' + paper + '" fill-opacity="' + (o.a == null ? 0.72 : o.a) + '"/>';
      if (o.line !== false) {
        var htag = 'data-k="line" data-n="' + (o.n || 'ring') + '" data-pts="' + pts.map(function (p) { return f(p[0]) + ',' + f(p[1]); }).join(' ') + '" data-closed="1"';
        hb += '<g ' + htag + '>' + draw('sketch', 'soft', pts, {
          w: o.w || (k < 1 ? 1.1 : 1.7 * k + 0.4), c: o.lc || hue, closed: true, exact: true,
          op: o.op == null ? 0.85 : o.op, paper: paper, seed: seed + 3,
        }) + '</g>';
      }
      return { def: '', body: hb };
    }
    var mis = o.mis != null ? o.mis : (1.4 * k + 0.4);
    var sp = pts.map(function (p) { return [p[0] + mis, p[1] + mis]; }), d = pathD(sp, true);
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    sp.forEach(function (p) { if (p[0] < x0) x0 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[0] > x1) x1 = p[0]; if (p[1] > y1) y1 = p[1]; });
    var ang = (o.ang == null ? -24 : o.ang) * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang);
    var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rad = Math.hypot(x1 - x0, y1 - y0) / 2 + 2;
    var X = function (u, v) { return f(cx + u * ca - v * sa) + ' ' + f(cy + u * sa + v * ca); };
    var waxA = '', waxB = '', idx = 0, step = 1.8 * k + 0.6;
    for (var v = -rad; v < rad; v += step * (0.8 + 0.45 * R()), idx++) {
      var seg = 'M' + X(-rad - 1 + R() * 2.5, v) + 'L' + X(rad + 1 - R() * 2.5, v + 0.6);
      if (idx % 3 === 1) waxB += seg; else waxA += seg;
    }
    var fl = '', nf = Math.max(1, Math.min(10, Math.round((x1 - x0) * (y1 - y0) / (36 * k * k))));
    for (var j = 0; j < nf; j++) {
      var fx = x0 + R() * (x1 - x0), fy = y0 + R() * (y1 - y0), L = (1.6 + R() * 2.6) * k;
      fl += 'M' + f(fx) + ' ' + f(fy) + 'l' + f(ca * L) + ' ' + f(sa * L);
    }
    var cid, def = '';
    if (typeof o.clip === 'function') cid = o.clip(d);
    else { cid = 'rc_' + (++cellUid) + '_' + seed; def = '<clipPath id="' + cid + '"><path d="' + d + '"/></clipPath>'; }
    var dark = mixHex(hue, pal.ink, 0.35), small = k < 1;
    var baseOp = Math.min(0.8, (o.a == null ? 0.4 : o.a) * (small ? 1.45 : 1));
    var body = (o.area ? '<path data-k="area" data-n="' + (o.n || 'body') + '" d="' + d + '" fill="none" fill-rule="evenodd" stroke="none"/>' : '')
      + '<path d="' + d + '" fill="' + hue + '" fill-opacity="' + baseOp.toFixed(2) + '"/>'
      + '<g clip-path="url(#' + cid + ')" data-k="crayon" fill="none" stroke-linecap="round">'
      + '<path d="' + waxA + '" stroke="' + hue + '" stroke-opacity="0.78" stroke-width="' + f(1.5 * k + 0.5) + '"/>'
      + '<path d="' + waxB + '" stroke="' + dark + '" stroke-opacity="0.50" stroke-width="' + f(1.2 * k + 0.4) + '"/>'
      + '<path d="' + fl + '" stroke="' + paper + '" stroke-opacity="0.55" stroke-width="' + f(0.7 * k + 0.4) + '"/></g>';
    if (o.line !== false) {
      var ltag = 'data-k="line" data-n="' + (o.n || 'body') + '" data-pts="' + pts.map(function (p) { return f(p[0]) + ',' + f(p[1]); }).join(' ') + '" data-closed="1"';
      body += '<g ' + ltag + '>' + draw('sketch', 'soft', pts, {
        w: o.w || (small ? 0.95 : 1.5 * k + 0.4), c: o.lc || (small ? pal.c4 : pal.ink), closed: true, exact: true,
        op: o.op == null ? (small ? 0.7 : 0.78) : o.op, paper: paper, seed: seed + 3,
      }) + '</g>';
    }
    return { def: def, body: body };
  }

  // ---------- Soft Pastel plot ground (locked via Set 4) ----------
  // Seamless 512 px canvas tile of lightened cream + diagonal pastel brush clusters + paper tooth.
  var plotUid = 0;
  function plotFill(x, y, w, h, pal, defs, o) {
    o = o || {};
    pal = pal || { paper: '#F4ECDD', paper2: '#E7DECB', c1: '#D84377', c2: '#5B40A4', ink: '#1E1A22' };
    var seed = o.seed || 701;
    var base = mixHex(pal.paper, '#FBF7EE', 0.5);
    var cache = Array.isArray(defs) ? (defs._rpPlotPats = defs._rpPlotPats || {}) : null;
    var key = [pal.paper, pal.paper2 || '', pal.c1, pal.c2, pal.ink, seed].join('|');
    var id = cache && cache[key];
    var inlineDef = '';
    if (!id) {
      var N = 512, R = rng(seed);
      var cv = document.createElement('canvas'); cv.width = N; cv.height = N;
      var c = cv.getContext('2d');
      c.fillStyle = base; c.fillRect(0, 0, N, N);
      c.lineCap = 'round';
      var tints = [
        mixHex(pal.paper, pal.c1, 0.22),
        mixHex(pal.paper, pal.c2, 0.20),
        '#FBF7EE',
        mixHex(pal.paper2 || pal.paper, pal.ink, 0.04),
      ];
      var rgbOf = function (h2) { return hex2rgb(h2).join(','); };
      var wrap = function (fn) {
        for (var dx = -N; dx <= N; dx += N) {
          for (var dy = -N; dy <= N; dy += N) fn(dx, dy);
        }
      };
      for (var n = 0; n < 700; n++) {
        var sx0 = R() * N, sy0 = R() * N;
        var ang = (-30 + (R() - 0.5) * 30) * Math.PI / 180;
        var k = 3 + Math.floor(R() * 3), gap = 5 + R() * 3, L = 30 + R() * 60;
        var col = tints[Math.floor(R() * tints.length)], al = 0.10 + R() * 0.12;
        var ca = Math.cos(ang), sa = Math.sin(ang);
        for (var i = 0; i < k; i++) {
          var off = (i - k / 2) * gap, sx = sx0 - sa * off, sy = sy0 + ca * off;
          var l = L * (0.6 + R() * 0.6);
          c.strokeStyle = 'rgba(' + rgbOf(col) + ',' + al.toFixed(3) + ')';
          c.lineWidth = 3 + R() * 4;
          wrap(function (dx, dy) {
            c.beginPath(); c.moveTo(sx + dx, sy + dy); c.lineTo(sx + dx + ca * l, sy + dy + sa * l); c.stroke();
          });
        }
      }
      for (var t = 0; t < 11000; t++) {
        var dark = R() < 0.5, sz = 0.8 + R() * 1.2;
        c.fillStyle = dark
          ? 'rgba(' + rgbOf(pal.ink) + ',' + (0.03 + R() * 0.05).toFixed(3) + ')'
          : 'rgba(255,255,255,' + (0.25 + R() * 0.35).toFixed(2) + ')';
        c.fillRect(R() * N, R() * N, sz, sz);
      }
      for (var s2 = 0; s2 < 90; s2++) {
        c.fillStyle = 'rgba(' + rgbOf(pal.ink) + ',' + (0.18 + R() * 0.25).toFixed(2) + ')';
        c.beginPath(); c.arc(R() * N, R() * N, 0.5 + R() * 0.8, 0, 6.2832); c.fill();
      }
      id = 'rp_plot_' + (++plotUid) + '_' + seed;
      var patStr = '<pattern id="' + id + '" patternUnits="userSpaceOnUse" width="' + N + '" height="' + N + '">'
        + '<image href="' + cv.toDataURL('image/png') + '" width="' + N + '" height="' + N + '"/></pattern>';
      if (Array.isArray(defs)) { defs.push(patStr); cache[key] = id; }
      else inlineDef = '<defs>' + patStr + '</defs>';
    }
    return '<g data-riso="stock">' + inlineDef
      + '<rect x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="' + f(h) + '" fill="' + base + '"/>'
      + '<rect x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="' + f(h) + '" fill="url(#' + id + ')"/></g>';
  }

  // ---------- Soft 4B pencil hand-lettering (Shantell Sans 600 -> textured graphite strokes) ----------
  function hashStr(str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h || 1;
  }
  function vn2(x, y, seed) {
    var xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    var sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    var h = function (ix, iy) {
      var n = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    };
    var a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }
  function boxBlur2D(src, W, H, r) {
    var tmp = new Float32Array(W * H), out = new Float32Array(W * H), dia = 2 * r + 1;
    for (var y = 0; y < H; y++) {
      var row = y * W, acc = 0;
      for (var k = -r; k <= r; k++) acc += src[row + Math.max(0, Math.min(W - 1, k))];
      for (var x = 0; x < W; x++) {
        tmp[row + x] = acc / dia;
        var addIdx = Math.min(W - 1, x + r + 1), remIdx = Math.max(0, x - r);
        acc += src[row + addIdx] - src[row + remIdx];
      }
    }
    for (var x2 = 0; x2 < W; x2++) {
      var acc2 = 0;
      for (var k2 = -r; k2 <= r; k2++) acc2 += tmp[Math.max(0, Math.min(H - 1, k2)) * W + x2];
      for (var y2 = 0; y2 < H; y2++) {
        out[y2 * W + x2] = acc2 / dia;
        var addY = Math.min(H - 1, y2 + r + 1), remY = Math.max(0, y2 - r);
        acc2 += tmp[addY * W + x2] - tmp[remY * W + x2];
      }
    }
    return out;
  }
  function bilerp(buf, W, H, x, y) {
    if (x < 0 || y < 0 || x >= W - 1 || y >= H - 1) {
      var cx = Math.max(0, Math.min(W - 1, Math.round(x))), cy = Math.max(0, Math.min(H - 1, Math.round(y)));
      return (x < -1 || y < -1 || x > W || y > H) ? 0 : buf[cy * W + cx];
    }
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, row = iy * W + ix;
    var a = buf[row], b = buf[row + 1], c = buf[row + W], d = buf[row + W + 1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  function synthesizePencilLayer(srcAlpha, W, H, S, seed, baseRgb, inkRgb, baseOp, outData) {
    var A0 = new Float32Array(W * H), A1 = new Float32Array(W * H);
    var inv34 = 1 / (34 * S), inv14 = 1 / (14 * S), amp0 = 0.6 * S, amp1 = 0.75 * S;
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        var idx = y * W + x;
        var n0x = (vn2(x * inv34, y * inv34, seed + 1) - 0.5) * 0.7 + (vn2(x * inv14, y * inv14, seed + 2) - 0.5) * 0.3;
        var n0y = (vn2(x * inv34, y * inv34, seed + 3) - 0.5) * 0.7 + (vn2(x * inv14, y * inv14, seed + 4) - 0.5) * 0.3;
        A0[idx] = bilerp(srcAlpha, W, H, x + n0x * amp0 * 2, y + n0y * amp0 * 2);
        var n1x = (vn2(x * inv34, y * inv34, seed + 11) - 0.5) * 0.7 + (vn2(x * inv14, y * inv14, seed + 12) - 0.5) * 0.3;
        var n1y = (vn2(x * inv34, y * inv34, seed + 13) - 0.5) * 0.7 + (vn2(x * inv14, y * inv14, seed + 14) - 0.5) * 0.3;
        A1[idx] = bilerp(srcAlpha, W, H, x - 0.55 * S + n1x * amp1 * 2, y - 0.40 * S + n1y * amp1 * 2);
      }
    }
    var C = boxBlur2D(A0, W, H, 2), C1 = boxBlur2D(A1, W, H, 2);
    var Jxx = new Float32Array(W * H), Jyy = new Float32Array(W * H), Jxy = new Float32Array(W * H);
    for (var y2 = 1; y2 < H - 1; y2++) {
      var r0 = (y2 - 1) * W, r1 = y2 * W, r2 = (y2 + 1) * W;
      for (var x2 = 1; x2 < W - 1; x2++) {
        var gx = (C[r0 + x2 + 1] + 2 * C[r1 + x2 + 1] + C[r2 + x2 + 1] - C[r0 + x2 - 1] - 2 * C[r1 + x2 - 1] - C[r2 + x2 - 1]) * 0.25;
        var gy = (C[r2 + x2 - 1] + 2 * C[r2 + x2] + C[r2 + x2 + 1] - C[r0 + x2 - 1] - 2 * C[r0 + x2] - C[r0 + x2 + 1]) * 0.25;
        var id2 = r1 + x2;
        Jxx[id2] = gx * gx; Jyy[id2] = gy * gy; Jxy[id2] = gx * gy;
      }
    }
    var Bxx = boxBlur2D(Jxx, W, H, 3), Byy = boxBlur2D(Jyy, W, H, 3), Bxy = boxBlur2D(Jxy, W, H, 3);
    var wx = -0.47, wy = 0.88, invT1 = 1 / (1.45 * S), invT2 = 1 / (8.5 * S), invD1 = 1 / (6.0 * S), invD2 = 1 / (1.7 * S), stF = 2.5 / S;
    for (var py = 0; py < H; py++) {
      for (var px = 0; px < W; px++) {
        var i = py * W + px, a0 = A0[i], a1 = A1[i], c0 = C[i];
        if (a0 <= 0.01 && a1 <= 0.01 && c0 <= 0.08) continue;
        var jxx = Bxx[i], jyy = Byy[i], jxy = Bxy[i];
        var nx = wx, ny = wy;
        if (jxx + jyy > 1e-5) {
          var ang = 0.5 * Math.atan2(2 * jxy, jxx - jyy);
          var tnx = Math.cos(ang), tny = Math.sin(ang);
          if (tnx * wx + tny * wy < 0) { tnx = -tnx; tny = -tny; }
          var bx = 0.6 * tnx + 0.4 * wx, by = 0.6 * tny + 0.4 * wy, bl = Math.hypot(bx, by) || 1;
          nx = bx / bl; ny = by / bl;
        }
        var tx = -ny, ty = nx;
        var e = Math.max(0, 1 - c0);
        var tooth = vn2(px * invT1, py * invT1, seed + 31);
        var strand = 0.5 + 0.5 * Math.sin((px * nx + py * ny) * stF + 2.4 * vn2(px * invT2, py * invT2, seed + 53));
        var dash = vn2((px * tx + py * ty) * invD1, (px * nx + py * ny) * invD2, seed + 71);
        var grain = dash * 0.58 + tooth * 0.42;
        var lo0 = 0.14 + 0.46 * e, hi0 = lo0 + 0.24;
        var cov0 = a0 * (0.72 + 0.28 * strand) * smooth(lo0, hi0, grain);
        var e1 = Math.max(0, 1 - C1[i]), lo1 = 0.28 + 0.42 * e1;
        var cov1 = a1 * 0.58 * smooth(lo1, lo1 + 0.26, tooth * 0.55 + dash * 0.45);
        var dust = (c0 > 0.06 && c0 < 0.28 && tooth > 0.78 && strand > 0.65) ? 0.22 * (tooth - 0.78) / 0.22 : 0;
        var al = Math.min(1, (cov0 + cov1 * (1 - cov0 * 0.65) + dust) * baseOp);
        if (al <= 0.004) continue;
        var mixLead = 0.14 * (1 - e) * strand;
        var rC = Math.round(baseRgb[0] + (inkRgb[0] - baseRgb[0]) * mixLead);
        var gC = Math.round(baseRgb[1] + (inkRgb[1] - baseRgb[1]) * mixLead);
        var bC = Math.round(baseRgb[2] + (inkRgb[2] - baseRgb[2]) * mixLead);
        var p4 = i * 4, srcA = outData[p4 + 3] / 255;
        if (srcA <= 0.001) {
          outData[p4] = rC; outData[p4 + 1] = gC; outData[p4 + 2] = bC; outData[p4 + 3] = Math.round(al * 255);
        } else {
          var outA = al + srcA * (1 - al);
          outData[p4] = Math.round((rC * al + outData[p4] * srcA * (1 - al)) / outA);
          outData[p4 + 1] = Math.round((gC * al + outData[p4 + 1] * srcA * (1 - al)) / outA);
          outData[p4 + 2] = Math.round((bC * al + outData[p4 + 2] * srcA * (1 - al)) / outA);
          outData[p4 + 3] = Math.round(outA * 255);
        }
      }
    }
  }
  function pencilizeHandText(svg, pal, o) {
    if (!svg) return 0;
    pal = pal || { paper: '#F4ECDD', ink: '#1E1A22' };
    o = o || {};
    var S = o.scale || 2, NS = 'http://www.w3.org/2000/svg';
    var inkRgb = hex2rgb(pal.ink || '#1E1A22');
    var list = Array.prototype.slice.call(svg.querySelectorAll(o.selector || 'text[data-font="hand"]'));
    var count = 0;
    var mCv = document.createElement('canvas'), mCtx = mCv.getContext('2d');
    list.forEach(function (el) {
      if (el.getAttribute('data-pencilized') === '1') return;
      el.setAttribute('font-weight', '600');
      var baseSize = parseFloat(el.getAttribute('font-size') || '42');
      var tx = parseFloat(el.getAttribute('x') || '0'), ty = parseFloat(el.getAttribute('y') || '0');
      var anchor = el.getAttribute('text-anchor') || 'start';
      var baseCol = (el.getAttribute('fill') || pal.ink || '#1E1A22').trim();
      var baseOp = parseFloat(el.getAttribute('fill-opacity') || el.getAttribute('opacity') || '1');
      var tr = el.getAttribute('transform') || '';
      var runs = [], curDx = 0, curDy = 0;
      Array.prototype.slice.call(el.childNodes).forEach(function (node) {
        if (node.nodeType === 3) {
          if (node.nodeValue) runs.push({ text: node.nodeValue, size: baseSize, dx: 0, dy: curDy, color: baseCol });
        } else if (node.nodeType === 1 && node.tagName.toLowerCase() === 'tspan') {
          curDx += parseFloat(node.getAttribute('dx') || '0');
          curDy += parseFloat(node.getAttribute('dy') || '0');
          runs.push({
            text: node.textContent || '',
            size: parseFloat(node.getAttribute('font-size') || baseSize),
            dx: curDx,
            dy: curDy,
            color: (node.getAttribute('fill') || baseCol).trim(),
          });
          curDx = 0;
        }
      });
      if (!runs.length) return;
      var glyphs = [], curX = 0, maxSz = baseSize, maxDy = 0;
      runs.forEach(function (r) {
        if (r.size > maxSz) maxSz = r.size;
        if (r.dy > maxDy) maxDy = r.dy;
        curX += r.dx;
        mCtx.font = '600 ' + (r.size * S) + "px 'Shantell Sans', cursive";
        var prefix = '';
        for (var ci = 0; ci < r.text.length; ci++) {
          var ch = r.text[ci], next = prefix + ch;
          var adv = (mCtx.measureText(next).width - mCtx.measureText(prefix).width) / S;
          glyphs.push({ ch: ch, size: r.size, x: curX, y: r.dy, color: r.color });
          curX += adv;
          prefix = next;
        }
      });
      var totalW = curX, svgW = 0;
      try { svgW = el.getComputedTextLength(); } catch (e) { svgW = 0; }
      if (svgW > 0 && totalW > 0) {
        var ratio = svgW / totalW;
        if (ratio >= 0.85 && ratio <= 1.15) {
          glyphs.forEach(function (g) { g.x *= ratio; });
          totalW = svgW;
        }
      }
      var x0 = anchor === 'middle' ? tx - totalW / 2 : anchor === 'end' ? tx - totalW : tx;
      var pad = Math.ceil(baseSize * 0.36), topPad = Math.ceil(pad * 0.5), botPad = Math.ceil(pad * 0.5);
      var asc = Math.ceil(maxSz * 0.96), desc = Math.ceil(maxSz * 0.44 + Math.max(0, maxDy));
      var cw = Math.max(4, Math.ceil(totalW + pad * 2)), ch = Math.max(4, topPad + asc + desc + botPad);
      var W = cw * S, H = ch * S;
      var seed = hashStr((el.textContent || '') + '|' + Math.round(tx) + '|' + Math.round(ty));
      var R = rng(seed);
      var colorList = [];
      glyphs.forEach(function (g) {
        g.jitterY = (R() - 0.5) * g.size * 0.035;
        g.jitterRot = (R() - 0.5) * 0.045;
        g.jitterSx = 1 + (R() - 0.5) * 0.035;
        if (colorList.indexOf(g.color) === -1) colorList.push(g.color);
      });
      var outCv = document.createElement('canvas'); outCv.width = W; outCv.height = H;
      var outCtx = outCv.getContext('2d'), outImg = outCtx.createImageData(W, H), outData = outImg.data;
      var srcCv = document.createElement('canvas'); srcCv.width = W; srcCv.height = H;
      var srcCtx = srcCv.getContext('2d');
      colorList.forEach(function (colHex, colIdx) {
        srcCtx.clearRect(0, 0, W, H);
        srcCtx.fillStyle = '#000';
        srcCtx.textBaseline = 'alphabetic';
        srcCtx.textAlign = 'left';
        glyphs.forEach(function (g) {
          if (g.color !== colHex || !g.ch || g.ch === ' ') return;
          srcCtx.save();
          srcCtx.font = '600 ' + (g.size * S) + "px 'Shantell Sans', cursive";
          srcCtx.translate((pad + g.x) * S, (topPad + asc + g.y + g.jitterY) * S);
          srcCtx.rotate(g.jitterRot);
          srcCtx.scale(g.jitterSx, 1);
          srcCtx.fillText(g.ch, 0, 0);
          srcCtx.restore();
        });
        var rawBytes = srcCtx.getImageData(0, 0, W, H).data;
        var srcAlpha = new Float32Array(W * H);
        for (var p = 0; p < W * H; p++) srcAlpha[p] = rawBytes[p * 4 + 3] / 255;
        var cRgb = /^#[0-9a-fA-F]{6}$/.test(colHex) ? hex2rgb(colHex) : inkRgb;
        synthesizePencilLayer(srcAlpha, W, H, S, seed + colIdx * 97, cRgb, inkRgb, baseOp, outData);
      });
      outCtx.putImageData(outImg, 0, 0);
      var img = document.createElementNS(NS, 'image');
      img.setAttribute('data-riso', 'hand');
      img.setAttribute('x', f(x0 - pad));
      img.setAttribute('y', f(ty - asc - topPad));
      img.setAttribute('width', f(cw));
      img.setAttribute('height', f(ch));
      img.setAttribute('preserveAspectRatio', 'none');
      img.setAttribute('href', outCv.toDataURL('image/png'));
      if (tr) img.setAttribute('transform', tr);
      el.parentNode.insertBefore(img, el);
      el.setAttribute('fill-opacity', '0');
      el.setAttribute('data-pencilized', '1');
      count++;
    });
    return count;
  }

  window.RisoPens = {
    rng: rng, f: f, hex2rgb: hex2rgb, mixHex: mixHex, smooth: smooth, noiseFn: noiseFn, resample: resample, arcLen: arcLen,
    normals: normals, displace: displace, pathD: pathD, openLoop: openLoop, extendEnds: extendEnds, ribbon: ribbon, dashSeq: dashSeq,
    strands: strands, VARIANTS: VARIANTS, draw: draw, SH_OFF: SH_OFF, plateShadow: plateShadow, boxShadow: boxShadow, rrectD: rrectD, restroke: restroke,
    blobPts: blobPts, cell: cell, plotFill: plotFill, pencilizeHandText: pencilizeHandText,
  };
})();
