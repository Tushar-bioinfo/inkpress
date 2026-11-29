/* LAB — Lab Notebook, polished for narrated film shots (ROUND3.md §3, look `lab`).

   Graph paper, a navy fineliner and three highlighters. Count the squares: structure sits on the 40 px grid.
   Type is 'Space Mono' 700 (labels, numbers, hero numbers); 'Shantell Sans' only for one short pointer tag.

   ROLES  ink #1B2759 (fineliner, all words) · soft · faint · paper #F6F3EA · a1 pink #FF86B8 · a1t (pink TEXT)
          a2 lilac #BCA8FF · a2t (lilac TEXT) · a3 pale lilac (quiet a2) · hi yellow #FFE066 (look here) · hit
          (yellow TEXT) · mix (pink over lilac, multiply) · math = ink
   GRID   40 px, every 5th line stronger; a major line runs through the stage centre column (x 960) and majors
          sit symmetric about y 540 (y 440 / 640).
   PENS   kernel names kept: outline/data/guide/hair/hand = fineliner, accent = highlighter (for Fable.kit/bio/figs)
   FILLS  kernel names kept: part/body (highlighter), tint/shade (lighter), absent (fineliner hatch)

   KIT  Fable.themes.lab.look (the film runtime sets Fable.look to it). Same names, arguments, options and return
        shapes as the riso look; the full reference for film authors is KIT.md. Every call takes S first and
        returns the drawn box {x,y,w,h,cx,cy,r,b} (axes: {sx, sy, box}; eqRow: [{tex, box, draw(o)}]). An option
        this look does not need is accepted and ignored (tone on disc, smooth, MIS offsets).
     L.G = 40, L.snap(v), L.union(box...)   grid step; snap to the nearest grid line; union of boxes
     L.card(S, lines, {size, x, y, maxW=1560, mark})  1-3 typed lines centred (default 960, 540); yellow swipe
                                                     under line `mark` (default the last; false = none)
     L.num(S, text, x, y, {size=220, color, anchor='middle', baseline='middle', maxW, swipe, textColor})
                                                     hero number, navy Space Mono, on a highlighter swipe in
                                                     `color` (default hi); y = vertical centre
     L.label(S, text, x, y, {size=44, color, anchor='middle', baseline='middle', caps, hand})  caps label;
                                                     colour is mapped to its text-safe role (a1 -> a1t); hand: tag
     L.tag(S, text, x, y, o)           = label with hand: true (the one pointer tag a shot may have)
     L.eq(S, tex, x, y, {size=72, color, anchor='middle', baseline='middle'})   bold KaTeX, navy
     L.eqRow(S, [tex], cx, cy, {size=72, gap=size*0.1})   terms on one baseline, row centred on (cx, cy); a term
                                                     that starts with ^ or _ hangs on the one before (no gap).
                                                     Draws nothing; returns [{tex, box, draw(o)}]
     L.block(S, x, y, w, h, {color='a2', tone, seed, outline})   highlighter area + fineliner rule (top-left
                                                     x, y; not snapped: snap in the film). tone 0..1 = one light
                                                     pass + dashed soft outline ("less, not yet")
     L.disc(S, x, y, r=14, {color, hollow})          ringed dot: fineliner ring + centre dot; a highlighter
                                                     colour adds a dab under it
     L.line(S, x1, y1, x2, y2, {color='ink', w='data'|'thin'|'guide'|px, dash, lint})   highlighter colours
                                                     draw a highlighter band with a navy fineliner core
     L.path(S, pts, {color='ink', w, closed, fill, stroke})  curve / outline; fill = role, true or {color, tone}
     L.axes(S, box, {x:{dom,ticks,label,fmt}, y:{...}, xAxis, yAxis})   box is snapped so edges sit on grid
                                                     lines and one data unit is a whole number of squares when
                                                     that keeps each side within 10 % of the asked size; else
                                                     the side snaps to the grid. Returns {sx, sy, box}: use them
     L.gap(S, x, y1, y2, {color='a1', label, side='right', w=24, tick=28})   highlighter band, fineliner, ticks
     L.arrow(S, x1, y1, x2, y2, {color='ink', bend=0.15, w='data'|'thin'|px, head=22})
     L.mark(S, box | {cx, cy, r}, {color='hi', pad}) yellow swipe over a box or a highlighter ring round a
                                                     circle; call BEFORE drawing the subject
     L.under(S, box, {color='hi', k=0.52})           swipe across the lower half of a word / number box
     L.unit(S, x, y, s, {color='hi', tone})          one unit square key (x, y top-left; snapped, centre kept)
     L.whole(S, x, y, size, counts, {colors=['a1','a2','hi']})   10 x 10 cells, row by row, each cell one
                                                     state; side within 10 % of size, snapped, centre kept;
                                                     box.parts[i] = {count, first, last, box} per share, box.cell
     L.letter(S, ch, x, y, {size=160, color, tone})  tile centred on (x, y), exactly size x 1.2 size

   Highlighter = 1 to 3 broad passes per area (along its long side), chisel-cut ends, feathered (soft) ends,
   darker seam where passes overlap, multiply over the grid, a little honest overshoot. Pass jitter is seeded
   from the start corner; pass `seed` when an area grows or moves so it does not shimmer.
   Furniture (page and film): four tiny fineliner corner ticks. No title, header, footer, page number, margin. */
(function () {
  'use strict';
  var F = window.Fable, G = F.geo, GS = 40;

  var PAPER = '#F6F3EA', NAVY = '#1B2759', SOFT = '#4A5687', FAINT = '#9AA6D0', GRID = '#B9C3E8';
  var PINK = '#FF86B8', LILAC = '#BCA8FF', YELLOW = '#FFE066', PALE = '#DCD2FF';
  var MIX = F.color.multiply(PINK, LILAC);
  var MONO = "'Space Mono', monospace", HAND = "'Shantell Sans', cursive";
  var ALPHA = 0.62;

  var L = {};
  L.G = GS;
  L.snap = function (v) { return Math.round(v / GS) * GS; };

  /* ------------------------------------------------------------ colour helpers */
  var HLROLES = ['a1', 'a2', 'a3', 'hi', 'mix'];
  var SAFE = { a1: 'a1t', a2: 'a2t', a3: 'a2t', hi: 'hit', mix: 'a1t' };
  function hexOf(S, c) { return String(S.col(c)).toLowerCase(); }
  function hlRole(S, c) {
    if (!c) return null;
    if (HLROLES.indexOf(c) >= 0) return c;
    var h = hexOf(S, c), I = S.theme.ink;
    for (var i = 0; i < HLROLES.length; i++) if (I[HLROLES[i]] && I[HLROLES[i]].toLowerCase() === h) return HLROLES[i];
    return null;
  }
  function isHL(S, c) { return !!hlRole(S, c); }
  function safe(S, c) { if (!c) return 'ink'; var r = hlRole(S, c); return r ? SAFE[r] : c; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function toneAlpha(t) { return 0.08 + 0.3 * clamp(t, 0, 1); }
  function rngFor(S, key) { return F.rng(F.hash('lab:' + key + ':' + S.seed)); }
  function nid(S, p) { S._labN = (S._labN || 0) + 1; return 'lab' + p + S._labN; }
  function f1(v) { return Math.round(v * 10) / 10; }
  function union(a, b) {
    if (!a) return b; if (!b) return a;
    var x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    return G.box(x, y, Math.max(a.r, b.r) - x, Math.max(a.b, b.b) - y);
  }
  function boxOf(pts, pad) { var b = G.bbox(pts); pad = pad || 0; return G.box(b.x - pad, b.y - pad, b.w + 2 * pad, b.h + 2 * pad); }
  /* accept a plain { x, y, w, h } wherever a box is taken (fills in r, b, cx, cy) */
  function boxIn(b) { return b && (b.r == null || b.b == null) && b.w != null ? G.box(b.x, b.y, b.w, b.h) : b; }
  L.union = function () { return [].slice.call(arguments).filter(Boolean).reduce(function (a, b) { return union(a, b); }, null); };
  L.MIS = [0, 0];                                     /* riso's plate offset; one plate here */
  L.ink = { paper: PAPER, pink: PINK, violet: LILAC, plum: MIX };   /* same keys as riso; films use role names */

  /* ------------------------------------------------------------ highlighter core */
  /* outline of one pass: a ribbon of width w along pts. k = chisel slant (the felt tip is held at an angle, so
     both ends are parallel slants), edges wobble gently, the cap bulges a little (a soft, not ruled, end). */
  function passOutline(pts, w, k, rnd, amp) {
    var P = G.resample(pts, 12), N = G.normals(P), n = P.length, hw = w / 2;
    var e1 = F.noise(Math.floor(rnd() * 1e9)), e2 = F.noise(Math.floor(rnd() * 1e9));
    var top = [], bot = [], s = 0, T = [];
    for (var i = 0; i < n; i++) {
      if (i) s += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      var a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      var tx = (b[0] - a[0]) / tl, ty = (b[1] - a[1]) / tl, h1 = hw + amp * e1(s / 70), h2 = hw + amp * e2(s / 70 + 31);
      T.push([tx, ty]);
      top.push([P[i][0] + N[i][0] * h1 + tx * k, P[i][1] + N[i][1] * h1 + ty * k]);
      bot.push([P[i][0] - N[i][0] * h2 - tx * k, P[i][1] - N[i][1] * h2 - ty * k]);
    }
    var bulge = Math.min(4, w * 0.07);
    function cap(p, q, t, sign) {
      var out = [];
      for (var j = 1; j < 6; j++) {
        var u = j / 6, bz = Math.sin(Math.PI * u) * bulge * sign;
        out.push([p[0] + (q[0] - p[0]) * u + t[0] * bz, p[1] + (q[1] - p[1]) * u + t[1] * bz]);
      }
      return out;
    }
    var loop = top.concat(cap(top[n - 1], bot[n - 1], T[n - 1], 1), bot.slice().reverse(), cap(bot[0], top[0], T[0], -1));
    return G.smooth(loop, true);
  }
  /* draw passes [{pts, w, k, amp}] of one ink as ONE multiply group (overlaps inside it darken: the seam) */
  function hlDraw(S, list, color, o) {
    o = o || {};
    var rnd = o.rnd || rngFor(S, o.seed || 'hl'), col = S.col(color), a = o.alpha != null ? o.alpha : ALPHA, mk = '', bb = null;
    list.forEach(function (ps) {
      var d = passOutline(ps.pts, ps.w, ps.k || 0, rnd, ps.amp != null ? ps.amp : 0.9);
      var A = ps.pts[0], B = ps.pts[ps.pts.length - 1];
      if (o.feather !== false && ps.pts.length === 2) {
        var len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, ux = (B[0] - A[0]) / len, uy = (B[1] - A[1]) / len, ext = (ps.k || 0) + 4;
        var tot = len + 2 * ext, f0 = Math.min(0.3, 18 / tot), f1_ = Math.min(0.3, 12 / tot), id = nid(S, 'g');
        S.defs.insertAdjacentHTML('beforeend', '<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + f1(A[0] - ux * ext) + '" y1="' + f1(A[1] - uy * ext) +
          '" x2="' + f1(B[0] + ux * ext) + '" y2="' + f1(B[1] + uy * ext) + '">' +
          '<stop offset="0" stop-color="' + col + '" stop-opacity="' + f1(a * 0.5 * 100) / 100 + '"/>' +
          '<stop offset="' + f0.toFixed(3) + '" stop-color="' + col + '" stop-opacity="' + a + '"/>' +
          '<stop offset="' + (1 - f1_).toFixed(3) + '" stop-color="' + col + '" stop-opacity="' + a + '"/>' +
          '<stop offset="1" stop-color="' + col + '" stop-opacity="' + f1(a * 0.62 * 100) / 100 + '"/></linearGradient>');
        mk += '<path d="' + d + '" fill="url(#' + id + ')"/>';
      } else mk += '<path d="' + d + '" fill="' + col + '" fill-opacity="' + a + '"/>';
      bb = union(bb, boxOf(ps.pts, ps.w / 2 + (ps.k || 0) + 3));
    });
    if (o.clip) {
      var cid = nid(S, 'c');
      S.defs.insertAdjacentHTML('beforeend', '<clipPath id="' + cid + '" clipPathUnits="userSpaceOnUse"><path d="' + o.clip + '"/></clipPath>');
      mk = '<g clip-path="url(#' + cid + ')">' + mk + '</g>';
      if (o.clipBB) bb = o.clipBB;
    }
    if (!bb) return null;
    S.raw(mk, { tex: o.tex === undefined ? 'hl' : o.tex, blend: 'multiply', bb: { x: bb.x, y: bb.y, w: bb.w, h: bb.h } });
    return bb;
  }
  /* cover a box with 1-3 passes along its long side. tight: stays inside (cells); rise: px the swipe climbs */
  function hlBox(S, b, color, o) {
    o = o || {};
    var x = b.x, y = b.y, w = b.w, h = b.h;
    if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; }
    if (w < 1 || h < 1) return G.box(x, y, w, h);
    var horiz = o.dir ? o.dir === 'x' : w >= h, sh = horiz ? h : w;
    var n = o.passes || (sh <= 64 ? 1 : sh <= 170 ? 2 : 3);
    var rnd = rngFor(S, o.seed || ('hb' + Math.round(x) + ',' + Math.round(y)));
    var tight = !!o.tight, spill = tight ? 0 : 2;
    /* neighbouring passes overlap by a narrow strip (5-12 px): that strip is the darker seam */
    var ovp = n > 1 ? clamp((sh / n) * 0.07, 5, 12) : 0, pw = (sh + 2 * spill + ovp * (n - 1)) / n;
    var k = tight ? 1 : Math.min(pw * 0.06, 5), list = [];
    var s0 = horiz ? x : y, s1 = horiz ? x + w : y + h, c0 = (horiz ? y : x) - spill;
    for (var i = 0; i < n; i++) {
      var c = c0 + pw / 2 + i * (pw - ovp) + (tight || n === 1 ? 0 : (rnd() - 0.5) * 2);
      var a0 = s0 + (tight ? 1 : -(1 + rnd() * 3)), a1 = s1 + (tight ? -1 : rnd() * 4 - 1);
      var drift = (tight ? 0 : (rnd() - 0.5) * 3) + (o.rise || 0);
      list.push({ pts: horiz ? [[a0, c + drift / 2], [a1, c - drift / 2]] : [[c - drift / 2, a0], [c + drift / 2, a1]], w: pw, k: k, amp: tight ? 0.35 : 0.9 });
    }
    return hlDraw(S, list, color, { alpha: o.alpha, tex: horiz ? 'hlx' : 'hly', rnd: rnd, clip: o.clip, clipBB: o.clipBB });
  }
  /* one pass along a line or curve */
  function hlStroke(S, pts, w, color, o) {
    o = o || {};
    var bb = G.bbox(pts), straight = pts.length === 2;
    return hlDraw(S, [{ pts: pts, w: w, k: straight ? Math.min(w * 0.12, 3) : 0, amp: 0.6 }], color,
      { alpha: o.alpha, tex: straight ? (bb.w >= bb.h ? 'hlx' : 'hly') : 'hl', feather: straight, seed: o.seed || ('hs' + Math.round(pts[0][0]) + ',' + Math.round(pts[0][1])) });
  }

  /* ------------------------------------------------------------ fineliner helpers */
  function rule(S, b, o) {
    o = o || {};
    var so = { pen: 'outline', w: o.w || 2.8, color: o.color || 'ink', lint: false, dash: o.dash || null };
    S.line(b.x, b.y, b.r, b.y, so); S.line(b.r, b.y, b.r, b.b, so);
    S.line(b.r, b.b, b.x, b.b, so); S.line(b.x, b.b, b.x, b.y, so);
  }

  /* ------------------------------------------------------------ math measure (same probe as S.math) */
  /* KaTeX has no bold large operators: \sum under \boldsymbol prints thin. Overprint it (\pmb) instead. */
  function boldOps(tex) { return String(tex).replace(/\\(sum|prod|int)(?![a-zA-Z])/g, '\\pmb{\\$1}'); }
  function mathMeasure(S, tex, size) {
    tex = boldOps(tex);
    var t = (S.theme.fonts.math && S.theme.fonts.math.bold) ? '\\boldsymbol{' + tex + '}' : tex;
    var html = window.katex ? window.katex.renderToString(t, { throwOnError: false, displayMode: false, output: 'html', trust: true }) : tex;
    var probe = F._probe;
    if (!probe) { probe = F._probe = document.createElement('div'); probe.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:nowrap;line-height:1.2'; document.body.appendChild(probe); }
    probe.style.fontSize = size + 'px';
    probe.innerHTML = '<span class="fb-m" style="display:inline-block">' + html + '<span class="fb-b" style="display:inline-block;width:0;height:0"></span></span>';
    var box = probe.firstChild.getBoundingClientRect(), base = probe.querySelector('.fb-b').getBoundingClientRect();
    return { w: box.width, h: box.height, asc: base.bottom - box.top };
  }

  /* ============================================================ the kit */
  L.under = function (S, box, o) {
    o = o || {};
    box = boxIn(box);
    var h = box.h, th = Math.max(16, h * (o.k || 0.52)), x0 = box.x - Math.max(6, h * 0.06), x1 = box.r + Math.max(8, h * 0.08);
    var y0 = box.b - th + h * 0.06;
    return hlBox(S, G.box(x0, y0, x1 - x0, th), o.color || 'hi', { dir: 'x', passes: o.passes || (th > 90 ? 2 : 1), rise: o.rise != null ? o.rise : Math.min(10, (x1 - x0) * 0.012), seed: o.seed });
  };

  L.label = function (S, text, x, y, o) {
    o = o || {};
    return S.text(text, x, y, { role: o.hand ? 'hand' : (o.role || 'label'), size: o.size || 44, color: safe(S, o.color || 'ink'), anchor: o.anchor || 'middle',
      baseline: o.baseline || 'middle', caps: o.hand ? undefined : o.caps, tracking: o.tracking, on: o.on, lint: o.lint });
  };
  L.tag = function (S, text, x, y, o) { return L.label(S, text, x, y, Object.assign({ size: 46 }, o || {}, { hand: true })); };

  L.num = function (S, text, x, y, o) {
    o = o || {};
    var size = o.size || 220, anchor = o.anchor || 'middle', base = { role: 'num', size: size };
    var m = S.measure(String(text), base);
    if (o.maxW && m.w > o.maxW) { size = size * o.maxW / m.w; base.size = size; m = S.measure(String(text), base); }
    /* y is the vertical centre of the figures; baseline 'alphabetic' / 'top' move it like S.text does */
    var cy = o.baseline === 'alphabetic' ? y - m.h / 2 : o.baseline === 'top' ? y + m.h / 2 : y;
    var x0 = anchor === 'middle' ? x - m.w / 2 : anchor === 'end' ? x - m.w : x;
    var sw = o.swipe === false ? null : (hlRole(S, o.color) || 'hi');
    if (sw) L.under(S, G.box(x0, cy - m.h / 2, m.w, m.h), { color: sw, seed: o.seed || 'num' + Math.round(x) + ',' + Math.round(y) });
    var b = S.text(String(text), x, cy, { role: 'num', size: size, anchor: anchor, baseline: 'middle', color: o.textColor || 'ink' });
    b.plates = 1;
    return b;
  };

  L.card = function (S, lines, o) {
    o = o || {};
    lines = [].concat(lines);
    var size = o.size;
    if (!size) {
      var wmax = 0;
      lines.forEach(function (l) { wmax = Math.max(wmax, S.measure(l, { role: 'display', size: 100 }).w); });
      size = Math.min(170, Math.floor(100 * (o.maxW || 1560) / Math.max(1, wmax)));
    }
    var lh = size * 1.32, cx = o.x == null ? 960 : o.x, cy = o.y == null ? 540 : o.y, top = cy - lh * (lines.length - 1) / 2;
    var mark = o.mark === false ? -1 : (o.mark == null ? lines.length - 1 : o.mark), out = null;
    lines.forEach(function (l, i) {
      var yy = top + i * lh, m = S.measure(l, { role: 'display', size: size });
      if (i === mark) L.under(S, G.box(cx - m.w / 2, yy - m.h / 2, m.w, m.h), { color: o.color || 'hi', seed: 'card' + i });
      out = union(out, S.text(l, cx, yy, { role: 'display', size: size, anchor: 'middle', baseline: 'middle', color: 'ink' }));
    });
    return out;
  };

  L.eq = function (S, tex, x, y, o) {
    o = o || {};
    var bold = o.bold == null ? true : o.bold;
    return S.math(bold ? boldOps(tex) : tex, x, y, { size: o.size || 72, color: safe(S, o.color || 'ink'), anchor: o.anchor || 'middle', baseline: o.baseline || 'middle', bold: bold, on: o.on, lint: o.lint });
  };
  L.eqRow = function (S, texs, cx, cy, o) {
    o = o || {};
    var size = o.size || 72, gap = o.gap == null ? size * 0.1 : o.gap;
    var items = texs.map(function (t, i) {
      var hang = i > 0 && /^[\^_]/.test(t), tex = hang ? '{}' + t : t, m = mathMeasure(S, tex, size);
      return { tex: tex, src: t, hang: hang, m: m };
    });
    var W = 0, asc = 0, desc = 0;
    items.forEach(function (it, i) { W += it.m.w + (i && !it.hang ? gap : 0); asc = Math.max(asc, it.m.asc); desc = Math.max(desc, it.m.h - it.m.asc); });
    var x = cx - W / 2, baseY = cy - (asc + desc) / 2 + asc;
    return items.map(function (it, i) {
      if (i && !it.hang) x += gap;
      var bx = x, box = G.box(bx, baseY - it.m.asc, it.m.w, it.m.h);
      x += it.m.w;
      return { tex: it.src, box: box, draw: function (d) {
        d = d || {};
        return S.math(boldOps(it.tex), bx, baseY, { size: size, color: safe(S, d.color || o.color || 'ink'), anchor: 'start', baseline: 'alphabetic', bold: true, on: d.on });
      } };
    });
  };

  L.block = function (S, x, y, w, h, o) {
    o = o || {};
    if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; }
    var b = G.box(x, y, w, h), c = o.color || 'a2', t = o.tone;
    if (w < 0.5 || h < 0.5) return b;
    if (isHL(S, c)) hlBox(S, b, c, t != null ? { passes: 1, alpha: toneAlpha(t), seed: o.seed } : { seed: o.seed, passes: o.passes });
    else S.fill({ d: G.poly(G.rect(x, y, w, h), true), bb: b }, { kind: 'hatch', color: safe(S, c), gap: 12, lw: 2, angle: -45, blend: 'multiply', alpha: t != null ? 0.4 : 0.8 }, { seed: o.seed });
    if (o.outline !== false) rule(S, b, t != null ? { color: 'soft', w: 2.2, dash: [9, 7] } : {});
    return b;
  };

  L.unit = function (S, x, y, s, o) {
    o = o || {};
    var s0 = s; s = Math.max(GS, L.snap(s));
    x = L.snap(x + (s0 - s) / 2); y = L.snap(y + (s0 - s) / 2);   /* snapped; centre kept to the nearest line */
    var b = G.box(x, y, s, s);
    hlBox(S, b, o.color || 'hi', { passes: 1, alpha: toneAlpha(o.tone == null ? 0.75 : o.tone), seed: o.seed || 'unit' + x + ',' + y });
    rule(S, b, {});
    return b;
  };

  L.disc = function (S, x, y, r, o) {
    o = o || {};
    r = r || 14;
    var c = o.color, hl = isHL(S, c);
    if (hl && !o.hollow) {
      var rr = r + 4, rnd = rngFor(S, o.seed || 'dab' + Math.round(x) + ',' + Math.round(y)), dx = 1 + rnd() * 1.5, dy = 0.5 + rnd();
      S.raw('<ellipse cx="' + f1(x + dx) + '" cy="' + f1(y + dy) + '" rx="' + f1(rr) + '" ry="' + f1(rr * 0.93) + '" fill="' + S.col(c) + '" fill-opacity="0.7"/>',
        { tex: 'hl', blend: 'multiply', bb: { x: x - rr, y: y - rr, w: 2 * rr + 3, h: 2 * rr + 3 } });
    }
    var rc = hl || !c ? 'ink' : safe(S, c);
    S.circle(x, y, r, { pen: 'outline', w: 2.8, color: rc, lint: false });
    if (!o.hollow) S.circle(x, y, Math.max(3.5, r * 0.3), { fill: { kind: 'flat', color: rc, blend: 'normal' }, stroke: false });
    return G.box(x - r - 2, y - r - 2, 2 * r + 4, 2 * r + 4);
  };

  L.line = function (S, x1, y1, x2, y2, o) {
    o = o || {};
    var c = o.color || 'ink', w = o.w || 'data', lint = o.lint === true;   /* lint (text-on-line) only when asked, as in riso */
    if (w === 'guide') S.line(x1, y1, x2, y2, { pen: 'guide', color: c === 'ink' ? 'soft' : safe(S, c), dash: o.dash || [10, 9], lint: false, seed: o.seed });
    else if (w === 'thin') S.line(x1, y1, x2, y2, { pen: 'outline', w: 2.6, color: safe(S, c), dash: o.dash, lint: lint, seed: o.seed });
    else if (isHL(S, c)) {
      hlStroke(S, [[x1, y1], [x2, y2]], typeof w === 'number' ? w : 20, c, { seed: o.seed });
      S.line(x1, y1, x2, y2, { pen: 'data', w: 3.2, color: 'ink', dash: o.dash, lint: lint, seed: o.seed });
    } else S.line(x1, y1, x2, y2, { pen: 'data', w: typeof w === 'number' ? w : 4.2, color: c, dash: o.dash, lint: lint, seed: o.seed });
    return boxOf([[x1, y1], [x2, y2]], 10);
  };

  L.path = function (S, pts, o) {
    o = o || {};
    var c = o.color || 'ink', w = o.w == null ? 'data' : o.w, bb = boxOf(pts, 0), lint = o.lint === true;
    if (o.fill && pts.length > 2) {
      var ft = typeof o.fill === 'object' ? o.fill : { color: o.fill === true ? 'a2' : o.fill };
      var fc = ft.color || 'a2', d = G.poly(pts, true);
      if (isHL(S, fc)) hlBox(S, bb, fc, Object.assign({ clip: d, clipBB: bb, seed: o.seed }, ft.tone != null ? { passes: 1, alpha: toneAlpha(ft.tone) } : {}));
      else S.fill({ d: d, bb: bb }, Object.assign({ kind: 'hatch', color: safe(S, fc), gap: 12, lw: 2, angle: -45, blend: 'multiply' }, ft.tone != null ? { alpha: 0.4 } : {}));
    }
    if (o.stroke !== false && w !== 0) {
      if (w === 'guide') S.stroke(pts, { pen: 'guide', color: c === 'ink' ? 'soft' : safe(S, c), dash: o.dash || [10, 9], close: o.closed, lint: false, seed: o.seed });
      else if (isHL(S, c)) {
        hlStroke(S, o.closed ? pts.concat([pts[0]]) : pts, typeof w === 'number' ? w : 20, c, { seed: o.seed });
        S.stroke(pts, { pen: 'data', w: 3.2, color: 'ink', close: o.closed, lint: lint, seed: o.seed, anchor: false });
      } else S.stroke(pts, { pen: 'data', w: w === 'thin' ? 2.6 : (typeof w === 'number' ? w : 4.2), color: c, close: o.closed, dash: o.dash, lint: lint, seed: o.seed, anchor: false });
    }
    return boxOf(pts, 10);
  };

  L.axes = function (S, box, o) {
    o = o || {};
    box = boxIn(box);
    var X = o.x || { dom: [0, 1] }, Y = o.y || { dom: [0, 1] }, K = F.kit;
    /* one data unit = a whole number of squares when that keeps the side within 10 % of the asked length;
       otherwise the side just snaps to the grid. The centre stays put (to the nearest grid line). */
    function fit(len, span, c) {
      var u = len / span, w = Math.max(GS, L.snap(len));
      if (u >= 30) { var ww = Math.max(1, Math.round(u / GS)) * GS * span; if (Math.abs(ww - len) <= 0.1 * len) w = ww; }
      return { a: L.snap(c - w / 2), w: w };
    }
    var fx = fit(box.w, X.dom[1] - X.dom[0], box.x + box.w / 2), fy = fit(box.h, Y.dom[1] - Y.dom[0], box.y + box.h / 2);
    var b = G.box(fx.a, fy.a, fx.w, fy.w);
    var sx = K.scale(X.dom[0], X.dom[1], b.x, b.r), sy = K.scale(Y.dom[0], Y.dom[1], b.b, b.y), ov = o.over == null ? 24 : o.over, tl = 12;
    var ax = { pen: 'outline', w: 3, color: o.color || 'ink', lint: false };
    if (o.xAxis !== false) S.line(b.x, b.b, b.r + ov, b.b, ax);
    if (o.yAxis !== false) S.line(b.x, b.b, b.x, b.y - ov, ax);
    function fmt(ax, v) { return ax.fmt ? ax.fmt(v) : K.fmt(v, Math.abs(v - Math.round(v)) < 1e-9 ? 0 : (Math.abs(v * 10 - Math.round(v * 10)) < 1e-9 ? 1 : 2)); }
    var ts = o.tickSize || 40;
    (X.ticks || []).slice(0, 4).forEach(function (v) {
      var px = sx(v);
      S.line(px, b.b, px, b.b + tl, { pen: 'hair', w: 2.4, color: 'ink', lint: false });
      S.text(fmt(X, v), px, b.b + tl + 12, { role: 'mono', size: ts, anchor: 'middle', baseline: 'top', color: 'soft' });
    });
    (Y.ticks || []).slice(0, 4).forEach(function (v) {
      var py = sy(v);
      S.line(b.x - tl, py, b.x, py, { pen: 'hair', w: 2.4, color: 'ink', lint: false });
      S.text(fmt(Y, v), b.x - tl - 14, py, { role: 'mono', size: ts, anchor: 'end', baseline: 'middle', color: 'soft' });
    });
    function lab(l, x, y, anchor) {
      if (!l) return;
      if (l.tex) S.math(l.tex, x, y, { size: 64, anchor: anchor, baseline: 'middle', color: 'ink', bold: true });
      else if (String(l).length === 1) S.math(String(l), x, y, { size: 64, anchor: anchor, baseline: 'middle', color: 'ink', bold: true });
      else L.label(S, l, x, y, { anchor: anchor, baseline: 'middle' });
    }
    lab(X.label, b.r + ov + 18, b.b, 'start');
    lab(Y.label, b.x, b.y - ov - 44, 'middle');
    return { sx: sx, sy: sy, box: b };
  };

  L.gap = function (S, x, y1, y2, o) {
    o = o || {};
    var c = o.color || 'a1', top = Math.min(y1, y2), bot = Math.max(y1, y2), bw = o.w || o.width || 24, th = (o.tick || 28) / 2;
    var out = G.box(x - Math.max(bw / 2 + 4, th), top - 2, 2 * Math.max(bw / 2 + 4, th), bot - top + 4);
    if (bot - top > 3) hlStroke(S, [[x, top], [x, bot]], bw, isHL(S, c) ? c : 'a1', { seed: o.seed || 'gap' + Math.round(x) + ',' + Math.round(y1) });
    S.line(x, top, x, bot, { pen: 'data', w: 3.4, color: 'ink', lint: false });
    if (bot - top > 6) {
      S.line(x - th, top, x + th, top, { pen: 'outline', w: 3, color: 'ink', lint: false });
      S.line(x - th, bot, x + th, bot, { pen: 'outline', w: 3, color: 'ink', lint: false });
    }
    if (o.label) out = union(out, L.label(S, o.label, o.side === 'left' ? x - 38 : x + 38, (top + bot) / 2, { anchor: o.side === 'left' ? 'end' : 'start', baseline: 'middle', color: o.labelColor || safe(S, c), size: o.size }));
    return out;
  };

  L.arrow = function (S, x1, y1, x2, y2, o) {
    o = o || {};
    var w = o.w === 'thin' ? 2.4 : typeof o.w === 'number' ? o.w : 3;   /* 'data' (default) = the 3 px hand pen */
    var pts = S.arrow([x1, y1], [x2, y2], { pen: 'hand', color: safe(S, o.color || 'ink'), bend: o.bend == null ? 0.15 : o.bend, headSize: o.head || o.headSize || 22, w: w, lint: o.lint === true, seed: o.seed });
    return boxOf(pts, 12);
  };

  L.mark = function (S, t, o) {
    o = o || {};
    var c = o.color || 'hi';
    if (t.r != null && t.w == null) {   /* a circle { cx, cy, r } or { x, y, r } (a box from G.box also has r = right edge) */
      var cx = t.cx != null ? t.cx : t.x, cy = t.cy != null ? t.cy : t.y, R = t.r + (o.pad == null ? 24 : o.pad), w = o.w || 16;
      var rnd = rngFor(S, o.seed || 'ring' + Math.round(cx) + ',' + Math.round(cy)), a0 = -2.2 + rnd() * 0.5;
      function arc(a, b) { var out = [], N = 28; for (var i = 0; i <= N; i++) { var q = a + (b - a) * i / N, k = 1 + 0.04 * Math.sin(q * 2 + 1.3); out.push([cx + R * k * Math.cos(q) * 1.04, cy + R * k * Math.sin(q)]); } return out; }
      hlDraw(S, [{ pts: arc(a0, a0 + 2 * Math.PI - 0.15), w: w, amp: 0.5 }, { pts: arc(a0 - 0.45, a0 + 0.35), w: w * 0.92, amp: 0.5 }], c, { tex: 'hl', rnd: rnd, feather: false });
      var ro = R * 1.04 * 1.04 + w / 2 + 1;   /* outer edge of the ring (x stretch 1.04, wobble up to 4 %) */
      return G.box(cx - ro, cy - ro, 2 * ro, 2 * ro);
    }
    t = boxIn(t);
    var pad = o.pad == null ? 14 : o.pad, b = G.box(t.x - pad, t.y - pad, t.w + 2 * pad, t.h + 2 * pad);
    hlBox(S, b, c, { seed: o.seed });
    return b;
  };

  L.whole = function (S, x, y, size, counts, o) {
    o = o || {};
    /* cell = whole grid squares when that keeps the side within 10 % of size; else half squares; else the
       nearest cell that keeps the outer edges on grid lines (side a multiple of 40). Centre kept. */
    var cols = o.colors || ['a1', 'a2', 'hi'], want = size || 400, cell = Math.max(1, Math.round(want / 10 / GS)) * GS;
    if (Math.abs(cell * 10 - want) > 0.1 * want) cell = Math.max(2, Math.round(want / 10 / (GS / 2))) * (GS / 2);
    if (Math.abs(cell * 10 - want) > 0.1 * want) cell = Math.max(1, Math.round(want / GS)) * GS / 10;
    var side = cell * 10;
    x = L.snap(x + (want - side) / 2); y = L.snap(y + (want - side) / 2);
    var state = [], parts = [], k = 0;
    counts.forEach(function (n, i) {
      n = Math.max(0, Math.round(n));
      var first = k;
      for (var j = 0; j < n && k < 100; j++) state[k++] = i;
      parts.push({ count: n, first: first, last: k - 1, box: null });
    });
    /* row by row: one tight pass per run of same-state cells (a careful hand, inside the lines) */
    /* rows of one ink touch under the cell rule (seam hidden by the fineliner); where two inks meet in a row
       each run stops 3 px short of the rule, so a cell is never two colours */
    var byInk = {}, inset = 3;
    for (var r = 0; r < 10; r++) {
      var c0 = 0;
      while (c0 < 10) {
        var s = state[r * 10 + c0], c1 = c0;
        while (c1 + 1 < 10 && state[r * 10 + c1 + 1] === s) c1++;
        if (s != null) {
          var bx = G.box(x + c0 * cell + inset, y + r * cell - 1, (c1 - c0 + 1) * cell - 2 * inset, cell + 2);
          (byInk[s] = byInk[s] || []).push(bx);
          parts[s].box = union(parts[s].box, G.box(x + c0 * cell, y + r * cell, (c1 - c0 + 1) * cell, cell));
        }
        c0 = c1 + 1;
      }
    }
    Object.keys(byInk).forEach(function (s) {
      var rnd = rngFor(S, (o.seed || 'whole') + s), list = byInk[s].map(function (bx) {
        var yc = bx.y + bx.h / 2, j = (rnd() - 0.5) * 1.2;
        return { pts: [[bx.x, yc + j], [bx.r, yc - j]], w: bx.h, k: 1, amp: 0.35 };
      });
      hlDraw(S, list, cols[s] || 'a2', { tex: 'hlx', rnd: rnd });
    });
    for (var g = 1; g < 10; g++) {
      S.line(x + g * cell, y, x + g * cell, y + side, { pen: 'hair', w: 2, color: 'ink', lint: false });
      S.line(x, y + g * cell, x + side, y + g * cell, { pen: 'hair', w: 2, color: 'ink', lint: false });
    }
    var out = G.box(x, y, side, side);
    rule(S, out, { w: 3 });
    out.parts = parts; out.cell = cell;
    return out;
  };

  L.letter = function (S, ch, x, y, o) {
    o = o || {};
    var s = o.size || 160, h = s * 1.2, b = G.box(x - s / 2, y - h / 2, s, h), t = o.tone;
    var c = o.color || (S.theme.bases && S.theme.bases[ch]) || 'a2';
    if (isHL(S, c)) hlBox(S, G.inset(b, 5), c, t != null ? { passes: 1, dir: 'y', alpha: toneAlpha(t), seed: o.seed || 'lt' + Math.round(x) } : { passes: 2, dir: 'y', seed: o.seed || 'lt' + Math.round(x) });
    else S.fill({ d: G.poly(G.rect(b.x + 6, b.y + 6, s - 12, h - 12), true), bb: G.inset(b, 6) }, { kind: 'hatch', color: c, gap: 15, lw: 2, angle: -45, jit: 0.6, blend: 'multiply', alpha: t != null ? 0.18 : 0.42 }, { seed: o.seed || 'lh' + Math.round(x) });
    rule(S, b, t != null ? { color: 'soft', w: 2.4 } : { w: 3 });
    S.text(ch, x, y, { role: 'mono', size: s * 0.66, anchor: 'middle', baseline: 'middle', color: t != null ? 'soft' : 'ink', caps: false });
    return b;
  };

  /* ------------------------------------------------------------ furniture: four tiny corner ticks */
  function corners(S) {
    var m = 40, a = 24, so = { pen: 'hair', w: 2, color: 'soft', lint: false, wobble: 0.15 };
    [[m, m, 1, 1], [S.W - m, m, -1, 1], [m, S.H - m, 1, -1], [S.W - m, S.H - m, -1, -1]].forEach(function (c, i) {
      S.line(c[0], c[1], c[0] + c[2] * a, c[1], Object.assign({ seed: 'cmh' + i }, so));
      S.line(c[0], c[1], c[0], c[1] + c[3] * a, Object.assign({ seed: 'cmv' + i }, so));
    });
  }

  /* ------------------------------------------------------------ theme */
  function hlFill(alpha) { return function (c) { return { kind: 'flat', color: c || 'a2', alpha: alpha, tex: 'hlx', blend: 'multiply' }; }; }
  var T = F.theme({
    id: 'lab', name: 'Lab Notebook', kind: 'light',
    paper: {
      color: PAPER, tooth: { freq: 0.9, depth: 0.18 },
      grid: { color: GRID, size: GS, major: 5, w: 2, alpha: 0.5, x: 160, y: 40 }
    },
    ink: { ink: NAVY, soft: SOFT, faint: FAINT, paper: PAPER, grid: GRID,
      a1: PINK, a1t: '#B3165F', a2: LILAC, a2t: '#5A3FC0', a3: PALE, a4: PALE, hi: YELLOW, hit: '#7A5C00', mix: MIX, math: NAVY },
    fonts: {
      display: { family: MONO, weight: 700, caps: true, tracking: 0.02, size: 120 },
      label: { family: MONO, weight: 700, caps: true, tracking: 0.03, size: 44 },
      mono: { family: MONO, weight: 700, size: 40 },
      num: { family: MONO, weight: 700, tracking: -0.03, size: 220 },
      body: { family: "'Space Grotesk'", weight: 600, size: 44 },
      hand: { family: HAND, weight: 600, size: 46 },
      vr: { family: "'KaTeX_Math'", style: 'italic', weight: 400, size: 44 },
      math: { size: 72, bold: true }
    },
    blend: 'multiply',
    tex: {
      /* highlighter: faint streaks along the stroke + a barely rough edge */
      hlx: { freq: 0.5, oct: 2, disp: 1.1, gain: 0.5, bias: 1.17, stretch: [0.05, 0.6] },
      hly: { freq: 0.5, oct: 2, disp: 1.1, gain: 0.5, bias: 1.17, stretch: [0.6, 0.05] },
      hl: { freq: 0.14, oct: 2, disp: 1.0, gain: 0.4, bias: 1.12 }
    },
    texText: null, texDisplay: null,
    pens: {
      outline: { w: 3, amp: 0.45, freq: 0.6, over: 4 },
      data: { w: 4.2, amp: 0.45, freq: 0.55, over: 4 },
      guide: { w: 2.4, amp: 0.35, freq: 0.6, over: 4 },
      hair: { w: 1.8, amp: 0.3, freq: 0.6, over: 3 },
      hand: { w: 3, amp: 0.55, freq: 0.8, over: 4 },
      accent: { w: 24, amp: 0.8, freq: 0.4, alpha: 0.62, blend: 'multiply', cap: 'butt', tex: 'hlx', step: 16 }
    },
    fills: {
      part: hlFill(0.62), body: hlFill(0.62), tint: hlFill(0.32), shade: hlFill(0.45),
      absent: function (c) { return { kind: 'hatch', color: c || 'soft', gap: 12, lw: 1.8, angle: -45 }; }
    },
    shadow: null,
    bases: { A: 'a1', T: 'a2', U: 'a2', G: 'hi', C: 'ink' },
    safe: 56, floor: 28,
    furniture: corners,
    filmFurniture: corners,
    film: { dim: 0.3 },
    look: L
  });
  F.looks = F.looks || {};
  F.looks.lab = T.look;
})();
