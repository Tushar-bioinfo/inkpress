/* embeddings — How is an embedding formed for an image?   (adv)

question:  how does a picture of tissue become a short list of numbers, where similar tissue gets similar numbers?
hook:      a stained tissue patch: violet nuclei (hematoxylin), pink fibres (eosin); the camera only saw squares of stain
wrong:     "just compare the pixels": slide one nucleus two squares and 8 pixels change (distance 2.83), while an empty
           patch differs by only 5 (2.24): by raw pixels the moved nucleus is farther than nothing at all
toy:       one 6 x 6 pixel crop (stain 0 or 1), a plus-shaped nucleus of 5 pixels; nucleus kernel [-1 1 -1 / 1 1 1 / -1 1 -1],
           fibre kernel [-1 -1 -1 / 1 1 1 / -1 -1 -1]; 16 windows -> a 4 x 4 match map; max -> 5.
           embeddings (nucleus, fibre): nucleus (5, 1), moved nucleus (5, 1), fibre patch (3, 3), empty (0, 0);
           darker stain (x2) -> (10, 2), 5.10 from home, as far as the empty patch.
picture:   the small kernel sliding over the pixel grid, its answers landing in the match map, the strongest one flying out
chain:     camera cuts into squares (pixelate) -> kernel lays on a window (window frame) -> multiply and add (5 lands) ->
           slides everywhere (map fills) -> keep strongest (5 flies out) -> moved nucleus, same max (peak moves, 5 stays) ->
           two kernels = two numbers = a point (points drop on plot) -> training reshapes kernel (numbers morph, points part)
moments:   pixelate the smooth nucleus; the slide filling the map; the peak walking while the max stays 5;
           the moved patch landing exactly on the original point; the kernel morphing into a plus while points split;
           the dark-stain point jumping away
terms:     kernel (the tiny pattern) · feature map (the map of matches) · max pooling (keep the strongest) ·
           embedding (the point / list of numbers) · contrastive learning (crops together, other tissue apart)
breaks:    a lab stains twice as dark: every match doubles, point jumps to (10, 2), as far as an empty patch
remember:  an image embedding is how strongly each learned pattern appears anywhere in the picture.

anatomy:  tissue patch: *nuclei (violet, chromatin stipple)*, *fibres (wavy pink streaks)*, gland lumen (white),
          gland epithelium ring (pale pink cytoplasm), spindle stromal nuclei, *pixels (the grid the camera cuts)*
medium:   the "medium" is the kernel: it slides window by window over the pixels; answers flow into the map;
          points travel in embedding space while training nudges kernel numbers
scales:   wide (whole patch) · close (6 x 6 pixel crop of one nucleus) · micro (one 3 x 3 window times the kernel)
doubts:   "a pattern of what?" -> kernel drawn as a little plus, a picture of a nucleus (kernel scene)
          "why does max ignore position?" -> shift scene: the peak walks across the map, the max stays 5
          "why do two numbers help?" -> plot: moved nucleus lands on the same spot, fibre and empty elsewhere
          "who picks the kernel numbers?" -> training scene: random kernel, points together; kernel morphs, points part
          "does it ignore everything?" -> breaks: darker stain jumps away

profile:  knows dot product / vectors / matrices (2): dot product recalled in one beat, never re-taught.
          anchor = stained tissue patches; formulas tied back to pixels via twin pictures above each symbol.
ink:      violet a2 = nucleus (stain, kernel, point); pink a1 = fibre / eosin; ink = structure.
*/
(function () {
  var F = Fable, G = F.geo, K = F.kit, fmt = K.fmt, words = K.words;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function ease(t) { return F.filmEase(t); }

  /* ------------------------------------------------------------------ numbers */
  var N = 6, KS = 3, M = N - KS + 1;                         /* 6 x 6 image, 3 x 3 kernel, 4 x 4 map */
  var PLUS = [[1, 2], [2, 1], [2, 2], [2, 3], [3, 2]];       /* the nucleus: 5 pixels, centre at row 2, col 2 */
  function image(fn) { var g = []; for (var r = 0; r < N; r++) { g.push([]); for (var c = 0; c < N; c++) g[r].push(fn(r, c)); } return g; }
  function nucImg(shift, v) { return image(function (r, c) { return PLUS.some(function (p) { return p[0] === r && p[1] + shift === c; }) ? v : 0; }); }
  var FIB_ROW = 4;
  function fibImg(v) { return image(function (r) { return r === FIB_ROW ? v : 0; }); }
  var IMG_A = nucImg(0, 1), IMG_MOVED = nucImg(2, 1), IMG_FIB = fibImg(1), IMG_EMPTY = image(function () { return 0; }), IMG_DARK = nucImg(0, 2);

  var KN = [[-1, 1, -1], [1, 1, 1], [-1, 1, -1]];           /* nucleus kernel: a little plus */
  var KF = [[-1, -1, -1], [1, 1, 1], [-1, -1, -1]];         /* fibre kernel: a bright stripe */
  var R1 = [[0.5, -0.5, 0.5], [-0.5, 0, -1], [0.5, 1, 0.5]];   /* untrained starting kernels: nucleus and fibre both land at (2, 1.5) */
  var R2 = [[0.5, 1, 0.5], [-0.5, -0.5, 0], [0.5, 0.5, 0.5]];

  /* @harvest conv2d: valid 2D cross-correlation of a numeric grid (rows x cols) with a k x k kernel -> (rows-k+1) x (cols-k+1) grid */
  function conv2d(g, k) {
    var n = k.length, R = g.length - n + 1, C = g[0].length - n + 1, m = [];
    for (var r = 0; r < R; r++) { m.push([]); for (var c = 0; c < C; c++) { var s = 0; for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) s += g[r + i][c + j] * k[i][j]; m[r].push(s); } }
    return m;
  }
  /* @harvest gridArgMax: largest value of a numeric grid with its first [row, col] in reading order -> { v, r, c } */
  function gridArgMax(m) {
    var best = { v: -Infinity, r: 0, c: 0 };
    m.forEach(function (row, r) { row.forEach(function (v, c) { if (v > best.v) best = { v: v, r: r, c: c }; }); });
    return best;
  }
  function lerpK(a, b, t) { return a.map(function (row, i) { return row.map(function (v, j) { return lerp(v, b[i][j], t); }); }); }
  function embed(img, k1, k2) { return [gridArgMax(conv2d(img, k1)).v, gridArgMax(conv2d(img, k2)).v]; }
  function dist(a, b) { var s = 0; for (var i = 0; i < a.length; i++) s += (a[i] - b[i]) * (a[i] - b[i]); return Math.sqrt(s); }
  function flat(g) { return [].concat.apply([], g); }

  var MAP_A = conv2d(IMG_A, KN), MAX_A = gridArgMax(MAP_A);            /* 5 at row 1, col 1 */
  var DOT_AT = MAX_A.r * M + MAX_A.c;                                   /* window index 5 */
  var CHANGED = flat(IMG_A).filter(function (v, i) { return v !== flat(IMG_MOVED)[i]; }).length;   /* 8 */
  var PIX_MOVED = dist(flat(IMG_A), flat(IMG_MOVED)), PIX_EMPTY = dist(flat(IMG_A), flat(IMG_EMPTY)); /* 2.83, 2.24 */
  var E_A = embed(IMG_A, KN, KF), E_MOVED = embed(IMG_MOVED, KN, KF), E_FIB = embed(IMG_FIB, KN, KF), E_EMPTY = embed(IMG_EMPTY, KN, KF), E_DARK = embed(IMG_DARK, KN, KF);
  var D_FIB = dist(E_A, E_FIB), D_EMPTY = dist(E_A, E_EMPTY), D_DARK = dist(E_A, E_DARK), D_MOVED = dist(E_A, E_MOVED);
  var E_A0 = embed(IMG_A, R1, R2), E_FIB0 = embed(IMG_FIB, R1, R2);   /* untrained: both land at the same spot */
  var DIMS = 512;
  if (D_MOVED !== 0 || dist(E_A0, E_FIB0) !== 0 || fmt(D_DARK, 2) !== fmt(D_EMPTY, 2)) console.warn('embeddings: toy numbers drifted');

  /* ------------------------------------------------------------------ the hero: a stained tissue patch (local units, 600 x 600) */
  var HALF = 300;
  var BODY = [[-HALF, -HALF], [HALF, -HALF], [HALF, HALF], [-HALF, HALF]];
  var FIBRES = [0, 1, 2, 3, 4, 5, 6, 7].map(function (j) {
    var y0 = -270 + j * 78, pts = [];
    for (var x = -320; x <= 320; x += 32) pts.push([x, y0 + 16 * Math.sin(x / 64 + j * 1.7) + 0.08 * x * (j % 2 ? 1 : -1)]);
    return pts;
  });
  var LUMEN = { x: -120, y: -100, rx: 110, ry: 72 };
  var GLAND = []; for (var gi = 0; gi < 14; gi++) {
    var ga = gi * 360 / 14, gr = ga * Math.PI / 180;
    GLAND.push({ x: LUMEN.x + (LUMEN.rx + 46) * Math.cos(gr), y: LUMEN.y + (LUMEN.ry + 46) * Math.sin(gr), a: ga });
  }
  var SPINDLE = [[-220, 170, 12], [-60, 230, -8], [40, 60, 15], [250, -40, 8], [210, -230, -12], [-250, 70, 18], [90, -250, 4]];
  var TOY = { x: 150, y: 160, r: 44 };                       /* the one nucleus the film follows */
  var CROP = { x: TOY.x - 2.5 * 30, y: TOY.y - 2.5 * 30, s: 6 * 30 };   /* 6 x 6 pixels of 30 units each */

  function tissue(S, pose, o) {
    var L = F.look; o = o || {};
    var dark = o.dark || 0;
    return L.figure(S, 'tissue', pose, function (P) {
      var body = P(BODY);
      L.path(S, body, { fill: { color: 'a1', tone: 0.2 + 0.12 * dark }, stroke: false });
      L.within(S, body, function () {
        FIBRES.forEach(function (f, j) { L.path(S, P(f), { color: 'a1', w: P.len(j % 2 ? 7 : 11), wobble: 0, seed: 'fib' + j }); });
        /* the gland: epithelium ring of pale cytoplasm round an empty lumen, nuclei at its base */
        var ring = G.ellipse(LUMEN.x, LUMEN.y, LUMEN.rx + 80, LUMEN.ry + 80, 48);
        L.path(S, P(ring), { fill: 'paper', stroke: false });
        L.path(S, P(ring), { fill: { color: 'a1', tone: 0.34 + 0.2 * dark }, stroke: false });
        L.path(S, P(G.ellipse(LUMEN.x, LUMEN.y, LUMEN.rx, LUMEN.ry, 40)), { fill: 'paper', stroke: false });
        GLAND.forEach(function (n, i) {
          var pts = G.turn(G.ellipse(n.x, n.y, 26, 15, 20), n.x, n.y, -n.a);
          L.path(S, P(pts), { fill: { color: 'a2', tone: Math.min(1, 0.85 + 0.3 * dark) }, stroke: false, seed: 'gn' + i });
        });
        SPINDLE.forEach(function (s, i) {
          var pts = G.turn(G.ellipse(s[0], s[1], 34, 10, 20), s[0], s[1], s[2]);
          L.path(S, P(pts), { fill: { color: 'a2', tone: Math.min(1, 0.85 + 0.3 * dark) }, stroke: false, seed: 'sp' + i });
        });
        /* the toy cell: its own cytoplasm, then the round nucleus with chromatin */
        L.path(S, P(G.ellipse(TOY.x, TOY.y, 78, 74, 40)), { fill: 'paper', stroke: false });
        L.path(S, P(G.ellipse(TOY.x, TOY.y, 78, 74, 40)), { fill: { color: 'a1', tone: 0.3 + 0.2 * dark }, stroke: false });
        var nuc = P(G.ellipse(TOY.x, TOY.y, TOY.r, TOY.r * 0.94, 36));
        L.path(S, nuc, { fill: { color: 'a2', tone: Math.min(1, 0.9 + 0.3 * dark) }, stroke: false, seed: 'toy' });
        if (P.k > 0.7) L.texture(S, nuc, 'stipple', { color: 'paper', seed: 'chrom' });
      });
    });
  }
  function heroBox(pose) { return G.box(pose.x - HALF * pose.k, pose.y - HALF * pose.k, 2 * HALF * pose.k, 2 * HALF * pose.k); }
  function cropBox(pose) { return G.box(pose.x + CROP.x * pose.k, pose.y + CROP.y * pose.k, CROP.s * pose.k, CROP.s * pose.k); }
  function toyBox(pose) { return G.box(pose.x + (TOY.x - TOY.r) * pose.k, pose.y + (TOY.y - TOY.r) * pose.k, 2 * TOY.r * pose.k, 2 * TOY.r * pose.k); }
  function frame(S, b, o) {
    var L = F.look; o = o || {};
    return L.path(S, [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]], { closed: true, color: o.color || 'ink', w: o.w || 8, wobble: 0, cap: 'butt', seed: o.seed || 'fr' });
  }

  /* ------------------------------------------------------------------ grids of values */
  /* @harvest valueGrid: draw a rows x cols numeric grid as square tinted cells (tone from value) at (x, y) with pitch s; returns box + cell(r, c) */
  function valueGrid(S, x, y, s, g, o) {
    var L = F.look; o = o || {};
    var gap = o.gap == null ? Math.max(4, s * 0.06) : o.gap, R = g.length, C = g[0].length;
    var top = o.top || 1;
    function cell(r, c) { return G.box(x + c * s + gap / 2, y + r * s + gap / 2, s - gap, s - gap); }
    g.forEach(function (row, r) {
      row.forEach(function (v, c) {
        var b = cell(r, c), show = o.only ? o.only(r, c) : true;
        if (!show) return;
        var col = typeof o.color === 'function' ? o.color(v, r, c) : (o.color || 'a2');
        var t = v > 0 ? (o.wash ? clamp(0.14 + 0.36 * v / top, 0.14, 0.5) : clamp(0.2 + 0.8 * v / top, 0.2, 1)) : 0.07;
        L.block(S, b.x, b.y, b.w, b.h, { color: v > 0 ? col : 'ink', tone: t, seed: (o.seed || 'g') + r + '_' + c });
      });
    });
    return { x: x, y: y, w: C * s, h: R * s, cx: x + C * s / 2, cy: y + R * s / 2, r: x + C * s, b: y + R * s, cell: cell };
  }
  function digits(S, gb, g, o) {
    var L = F.look; o = o || {};
    g.forEach(function (row, r) {
      row.forEach(function (v, c) {
        if (o.only && !o.only(r, c)) return;
        var b = gb.cell(r, c);
        L.num(S, fmt(v, o.d || 0), b.cx, b.cy, { size: o.size || 48, color: 'ink', seed: 'd' + r + c });
      });
    });
  }
  /* a kernel: +1 cells inked, -1 cells pale, value printed in each */
  function kernel(S, x, y, s, k, o) {
    var L = F.look; o = o || {};
    var gap = Math.max(5, s * 0.07), col = o.color || 'a2';
    function cell(r, c) { return G.box(x + c * s + gap / 2, y + r * s + gap / 2, s - gap, s - gap); }
    k.forEach(function (row, r) {
      row.forEach(function (v, c) {
        var b = cell(r, c);
        L.block(S, b.x, b.y, b.w, b.h, { color: v > 0 ? col : 'ink', tone: v > 0 ? (o.nums === false ? clamp(0.25 + 0.55 * v, 0.2, 0.8) : clamp(0.12 + 0.33 * v, 0.12, 0.45)) : 0.06 + 0.04 * Math.abs(v), seed: (o.seed || 'k') + r + c });
        if (o.nums !== false) L.num(S, fmt(v, o.d || 0), b.cx, b.cy, { size: o.size || 52, color: 'ink', seed: 'kn' + r + c });
      });
    });
    return { x: x, y: y, w: 3 * s, h: 3 * s, cx: x + 1.5 * s, cy: y + 1.5 * s, r: x + 3 * s, b: y + 3 * s, cell: cell };
  }
  function nucColor() { return 'a2'; }

  /* ------------------------------------------------------------------ cards */
  function card(lines) { return function (S) { F.look.card(S, lines); }; }

  /* ------------------------------------------------------------------ scene: the patch (hook) */
  var HERO = { x: 620, y: 540, k: 1.4 };
  function patch(S, c) {
    var L = F.look, hb = heroBox(HERO), tb = toyBox(HERO);
    c.part('patch', function () { tissue(S, HERO); });
    c.part('tag:nuc', function () {
      var t = L.tag(S, 'nucleus', 1320, 300);
      L.link(S, t, tb, { color: 'ink' });
    }, { tie: 'patch' });
    c.part('tag:fib', function () {
      var fp = FIBRES[7][16], px = HERO.x + fp[0] * HERO.k, py = HERO.y + fp[1] * HERO.k;
      var t = L.tag(S, 'fibre', 1320, 860);
      L.link(S, t, G.box(px - 30, py - 20, 60, 40), { color: 'ink' });
    }, { tie: 'patch' });
    void hb;
  }

  /* ------------------------------------------------------------------ scene: the ask (patch -> a short list) */
  var SMALL = { x: 440, y: 540, k: 0.95 };
  function ask(S, c) {
    var L = F.look, hb = heroBox(SMALL);
    c.part('patch', function () { tissue(S, SMALL); });
    c.part('vec', function (q) {
      var n = 6, s = 110, x0 = 1180, y0 = 540 - n * s / 2, shown = Math.round(n * q);
      for (var i = 0; i < shown; i++) L.block(S, x0, y0 + i * s + 6, s * 1.6, s - 12, { color: 'a2', tone: 0.18, seed: 'vs' + i });
      L.link(S, hb, G.box(x0, y0, s * 1.6, n * s), { color: 'ink' });
    }, { dur: 1.0 });
  }

  /* ------------------------------------------------------------------ scene: pixels (smooth nucleus -> squares) */
  var PX = { x: 800, y: 210, s: 110 };
  var THUMB = { x: 300, y: 540, k: 0.6 };
  function pixels(S, c) {
    var L = F.look, q = c.v('px', 0);
    var gb = { x: PX.x, y: PX.y, w: N * PX.s, h: N * PX.s };
    c.part('thumb', function () {
      tissue(S, THUMB);
      frame(S, cropBox(THUMB), { w: 6, seed: 'tc' });
      L.link(S, cropBox(THUMB), G.box(PX.x - 20, PX.y, 10, N * PX.s), { color: 'ink' });
    });
    c.part('cell', function () {
      var cx = PX.x + 2.5 * PX.s, cy = PX.y + 2.5 * PX.s, sc = PX.s / 30;
      c.dim(1 - q, function () {
        L.block(S, PX.x, PX.y, N * PX.s, N * PX.s, { color: 'a1', tone: 0.2, seed: 'bg' });
        var cyto = G.ellipse(cx, cy, 78 * sc, 74 * sc, 40);
        L.path(S, cyto, { fill: { color: 'a1', tone: 0.32 }, stroke: false });
        var nuc = G.ellipse(cx, cy, TOY.r * sc, TOY.r * 0.94 * sc, 40);
        L.path(S, nuc, { fill: 'a2', stroke: false, seed: 'bn' });
        L.texture(S, nuc, 'stipple', { color: 'paper', seed: 'bnc' });
      });
      c.dim(q, function () { valueGrid(S, PX.x, PX.y, PX.s, IMG_A, { color: nucColor, wash: true, seed: 'pa' }); });
    });
    c.part('digits', function () {
      var gg = valueGrid(S, PX.x, PX.y, PX.s, IMG_A, { only: function () { return false; } });
      digits(S, gg, IMG_A, { size: 52 });
    });
    void gb;
  }

  /* ------------------------------------------------------------------ scene: wrong guess (compare raw pixels) */
  var WG = { s: 66 };
  var WA = { x: 150, y: 540 - 3 * 66 + 30 }, WM = { x: 860, y: 100 }, WE = { x: 860, y: 584 };
  function wrong(S, c) {
    var L = F.look, sh = Math.round(c.v('sh', 0));
    var moving = nucImg(sh, 1);
    var ga = { x: WA.x, y: WA.y, w: N * WG.s, h: N * WG.s }, gm = G.box(WM.x, WM.y, N * WG.s, N * WG.s), ge = G.box(WE.x, WE.y, N * WG.s, N * WG.s);
    c.part('gA', function () {
      valueGrid(S, WA.x, WA.y, WG.s, IMG_A, { color: nucColor, seed: 'wa' });
      L.label(S, 'nucleus', WA.x + N * WG.s / 2, WA.y - 60, { size: 48, caps: false });
    });
    c.part('gM', function () {
      valueGrid(S, WM.x, WM.y, WG.s, moving, { color: nucColor, seed: 'wm' });
      L.link(S, G.box(ga.x, ga.y, ga.w, ga.h), gm, { color: 'ink' });
      L.label(S, 'moved', 1420, WM.y + N * WG.s / 2 - 130, { size: 48, caps: false, anchor: 'start' });
    });
    c.part('diff', function () {
      var gg = valueGrid(S, WM.x, WM.y, WG.s, moving, { only: function () { return false; } });
      IMG_A.forEach(function (row, r) { row.forEach(function (v, cc) { if (v !== IMG_MOVED[r][cc]) { var b = gg.cell(r, cc); L.disc(S, b.cx, b.cy, 15, { color: 'a1' }); } }); });
    });
    c.part('d:moved', function (q) { L.num(S, fmt(PIX_MOVED * q, 2), 1400, WM.y + N * WG.s / 2, { size: 160, anchor: 'start', seed: 'dm' }); }, { dur: 1.0 });
    c.part('gE', function () {
      valueGrid(S, WE.x, WE.y, WG.s, IMG_EMPTY, { seed: 'we' });
      L.link(S, G.box(ga.x, ga.y, ga.w, ga.h), ge, { color: 'ink' });
      L.label(S, 'empty', 1420, WE.y + N * WG.s / 2 - 130, { size: 48, caps: false, anchor: 'start' });
    });
    c.part('d:empty', function (q) { L.num(S, fmt(PIX_EMPTY * q, 2), 1400, WE.y + N * WG.s / 2, { size: 160, anchor: 'start', seed: 'de' }); }, { dur: 1.0 });
  }

  /* ------------------------------------------------------------------ scene: the kernel slides */
  var IM = { x: 110, y: 250, s: 100 };          /* image 600 x 600 */
  var KB = { x: 790, y: 420, s: 100 };          /* kernel 300 x 300 */
  var MP = { x: 1330, y: 250, s: 110 };         /* map 440 x 440 */
  function winBox(i) { var r = Math.floor(i / M), cc = i % M; return G.box(IM.x + cc * IM.s, IM.y + r * IM.s, KS * IM.s, KS * IM.s); }
  function slideState(sl) {
    /* sl = 0: window parked on the nucleus (index DOT_AT); 0..1 glides back to window 0; k..k+1 visits window k-1 */
    if (sl <= 1) { var a = winBox(DOT_AT), b = winBox(0), e = ease(sl); return { box: G.box(lerp(a.x, b.x, e), lerp(a.y, b.y, e), a.w, a.h), filled: sl > 0 ? 0 : -1 }; }
    var u = sl - 1, i = Math.min(M * M - 1, Math.floor(u)), f = u - i;
    var from = winBox(Math.max(0, i - 1)), to = winBox(i), g = i === 0 ? 1 : ease(clamp(f / 0.35, 0, 1));
    return { box: G.box(lerp(from.x, to.x, g), lerp(from.y, to.y, g), to.w, to.h), filled: u >= M * M ? M * M : i + (f > 0.35 ? 1 : 0) };
  }
  function slide(S, c) {
    var L = F.look, sl = c.v('sl', 0), sh = Math.round(c.v('sh', 0));
    var img = nucImg(sh, 1), map = conv2d(img, KN), best = gridArgMax(map), st = slideState(sl);
    var allMap = c.v('all', 0) > 0.5;
    c.part('img', function () {
      var gb = valueGrid(S, IM.x, IM.y, IM.s, img, { color: nucColor, wash: true, seed: 'im' });
      digits(S, gb, img, { size: 46 });
    });
    c.part('win', function () { frame(S, st.box, { w: 10, seed: 'win' }); });
    c.part('kern', function () { kernel(S, KB.x, KB.y, KB.s, KN, { seed: 'kn' }); });
    c.part('kterm', function () { L.term(S, 'kernel', KB.x + 1.5 * KB.s, KB.y - 90); }, { tie: 'kern' });
    c.part('map', function () {
      var gb = valueGrid(S, MP.x, MP.y, MP.s, map, { color: nucColor, top: 5, wash: true, seed: 'mp', only: function (r, cc) { var i = r * M + cc; return allMap || i < st.filled || (st.filled < 0 && i === DOT_AT); } });
      digits(S, gb, map, { size: 50, top: 5, only: function (r, cc) { var i = r * M + cc; return allMap || i < st.filled || (st.filled < 0 && i === DOT_AT); } });
    });
    c.part('mterm', function () { L.term(S, 'feature map', MP.x + 2 * MP.s, MP.y + M * MP.s + 70); }, { tie: 'map' });
    c.part('pool', function (q) {
      var b = G.box(MP.x + best.c * MP.s, MP.y + best.r * MP.s, MP.s, MP.s), tx = 1050, ty = 450;
      frame(S, b, { color: 'a1', w: 10, seed: 'pk' });
      var e = ease(q);
      L.num(S, fmt(best.v, 0), lerp(b.cx, tx, e), lerp(b.cy, ty, e), { size: lerp(50, 170, e), color: 'a2', seed: 'pool' });
    }, { dur: 1.2 });
    c.part('pterm', function () { L.term(S, 'max pooling', 1050, 630, { size: 56 }); }, { tie: 'pool' });
  }

  /* ------------------------------------------------------------------ scene: two kernels, a table */
  var KF_POS = { x: 120, y: 330, s: 130 };
  var ROWS = [
    { name: 'nucleus', e: E_A }, { name: 'moved', e: E_MOVED }, { name: 'fibre', e: E_FIB }, { name: 'empty', e: E_EMPTY }
  ];
  function twoKernels(S, c) {
    var L = F.look;
    var tb = L.table(S, { cols: ['patch', 'nucleus', 'fibre'], rows: ROWS.map(function (r) { return [r.name, fmt(r.e[0], 0), fmt(r.e[1], 0)]; }), cx: 1290, cy: 560, colW: [260, 230, 210], rowH: 110, size: 56 });
    c.part('kf', function () {
      kernel(S, KF_POS.x, KF_POS.y, KF_POS.s, KF, { color: 'a1', seed: 'kf' });
      L.label(S, 'fibre kernel', KF_POS.x + 1.5 * KF_POS.s, KF_POS.y - 70, { size: 52, caps: false });
    });
    c.part('tab', function () { tb.drawHeader(); });
    ROWS.forEach(function (r, i) {
      c.part('tab:' + i, function () { tb.row(i).draw({ kind: i === 2 ? 'plain' : 'plain' }); });
    });
  }

  /* ------------------------------------------------------------------ scene: embedding space (a plot) */
  var PB = G.box(560, 200, 900, 450), XD = [0, 10], YD = [0, 5];
  var AX = { x: { dom: XD, ticks: [0, 5, 10], label: 'nucleus' }, y: { dom: YD, ticks: [0, 5], label: 'fibre' } };
  function sx(v) { return PB.x + (v - XD[0]) / (XD[1] - XD[0]) * PB.w; }
  function sy(v) { return PB.b - (v - YD[0]) / (YD[1] - YD[0]) * PB.h; }
  function space(S, c) {
    var L = F.look, mv = c.v('mv', 0);
    c.part('axes', function () { L.axes(S, PB, AX); });
    c.part('pt:a', function () {
      L.disc(S, sx(E_A[0]), sy(E_A[1]), 22, { color: 'a2' });
      L.label(S, 'nucleus', sx(E_A[0]) + 50, sy(E_A[1]) - 60, { size: 48, caps: false, anchor: 'start' });
    });
    c.part('pt:m', function () {
      var x0 = sx(E_MOVED[0]) + 330, y0 = sy(E_MOVED[1]), e = ease(mv), px = lerp(x0, sx(E_MOVED[0]), e);
      L.disc(S, px, y0, 32, { color: 'a2', hollow: true });
      L.label(S, 'moved', px + 50, y0 + 50, { size: 48, caps: false, anchor: 'start' });
    });
    c.part('pt:f', function () {
      L.disc(S, sx(E_FIB[0]), sy(E_FIB[1]), 22, { color: 'a1' });
      L.label(S, 'fibre', sx(E_FIB[0]) - 50, sy(E_FIB[1]) - 50, { size: 48, caps: false, anchor: 'end' });
      L.dim(S, sx(E_FIB[0]), sy(E_FIB[1]), sx(E_A[0]), sy(E_A[1]), fmt(D_FIB, 2), { side: -1, off: 50, size: 56 });
    });
    c.part('pt:e', function () {
      L.disc(S, sx(E_EMPTY[0]), sy(E_EMPTY[1]), 22, { color: 'ink', hollow: true });
      L.label(S, 'empty', sx(E_EMPTY[0]) + 50, sy(E_EMPTY[1]) - 60, { size: 48, caps: false, anchor: 'start' });
    });
    c.part('eterm', function () { L.term(S, 'embedding', sx(E_A[0]) + 280, sy(E_A[1]) - 200); }, { tie: 'pt:a' });
  }

  /* ------------------------------------------------------------------ scene: scale (hundreds of kernels, stacked) */
  function scale(S, c) {
    var L = F.look, n = Math.round(c.v('n', 2));
    var cols = 32, rows = DIMS / cols, s = 40, x0 = 960 - cols * s / 2, y0 = 300;
    c.part('slots', function () {
      for (var i = 0; i < n; i++) {
        var r = Math.floor(i / cols), cc = i % cols;
        L.block(S, x0 + cc * s + 3, y0 + r * s + 3, s - 6, s - 6, { color: i < 1 ? 'a2' : i < 2 ? 'a1' : 'a2', tone: i < 2 ? 0.8 : 0.35, seed: 'sl' + (i % 7) });
      }
    });
    c.part('count', function () { L.num(S, fmt(n, 0), 960, 170, { size: 170, seed: 'cnt' }); });
  }
  var STACK = ['edges', 'blobs', 'nuclei', 'glands'], ST_X = [270, 730, 1190, 1650];
  function stack(S, c) {
    var L = F.look;
    STACK.forEach(function (w, i) {
      c.part('st:' + i, function () {
        var b = L.chip(S, w, ST_X[i], 540, { color: i < 2 ? 'a1' : 'a2', tone: 0.3, size: 80, w: 340, h: 170, caps: false });
        if (i > 0) L.arrow(S, ST_X[i - 1] + 178, 540, b.x - 8, 540, { color: 'ink' });
      });
    });
  }

  /* ------------------------------------------------------------------ scene: training */
  var TK1 = { x: 110, y: 150, s: 120 }, TK2 = { x: 110, y: 590, s: 120 };
  var PB2 = G.box(700, 260, 800, 400);
  function tx(v) { return PB2.x + v / 10 * PB2.w; }
  function ty(v) { return PB2.b - v / 5 * PB2.h; }
  function train(S, c) {
    var L = F.look, t = c.v('learn', 0);
    var k1 = lerpK(R1, KN, t), k2 = lerpK(R2, KF, t);
    var ea = embed(IMG_A, k1, k2), em = embed(IMG_MOVED, k1, k2), ef = embed(IMG_FIB, k1, k2);
    c.part('tk', function () {
      kernel(S, TK1.x, TK1.y, TK1.s, k1, { d: 1, size: 44, seed: 't1' });
      kernel(S, TK2.x, TK2.y, TK2.s, k2, { d: 1, size: 44, color: 'a1', seed: 't2' });
    });
    c.part('tax', function () { L.axes(S, PB2, { x: { dom: [0, 10], ticks: [0, 5, 10], label: 'nucleus' }, y: { dom: [0, 5], ticks: [0, 5], label: 'fibre' } }); });
    /* names sit in a key above the plot, so the moving points never run through text */
    c.part('tp:a', function () {
      L.disc(S, tx(ea[0]), ty(ea[1]), 22, { color: 'a2' });
      L.disc(S, tx(em[0]), ty(em[1]), 32, { color: 'a2', hollow: true });
      L.disc(S, 1240, 150, 20, { color: 'a2' });
      L.label(S, 'two crops', 1280, 150, { size: 48, caps: false, anchor: 'start' });
    });
    c.part('tp:f', function () {
      L.disc(S, tx(ef[0]), ty(ef[1]), 22, { color: 'a1' });
      L.disc(S, 880, 150, 20, { color: 'a1' });
      L.label(S, 'fibre', 920, 150, { size: 48, caps: false, anchor: 'start' });
    });
    c.part('cterm', function () { L.term(S, 'contrastive learning', 1100, 900, { size: 56 }); }, { tie: 'tp' });
  }

  /* ------------------------------------------------------------------ scene: formula with twins */
  var EQ = ['e_k', '=', '\\max_{p}', 'W_k', '\\cdot', 'x_p'];
  function formula(S, c) {
    var L = F.look;
    var row = L.eqRow(S, EQ, 960, 600, { size: 140, gap: 80 });
    var bx = {}; row.forEach(function (it, i) { bx[i] = it.box; });
    c.part('sym:e', function () { row[0].draw(); });
    c.part('sym:eq', function () { row[1].draw(); });
    c.part('sym:max', function () { row[2].draw(); });
    c.part('sym:W', function () { row[3].draw(); });
    c.part('sym:dot', function () { row[4].draw(); });
    c.part('sym:x', function () { row[5].draw(); });
    var TY = 290, TS = 62;
    c.part('tw:x', function () {
      var g = [IMG_A[1].slice(1, 4), IMG_A[2].slice(1, 4), IMG_A[3].slice(1, 4)];
      valueGrid(S, bx[5].cx - 1.5 * TS, TY - 1.5 * TS, TS, g, { color: nucColor, seed: 'twx' });
    }, { tie: 'sym:x' });
    c.part('tw:W', function () { kernel(S, bx[3].cx - 1.5 * TS, TY - 1.5 * TS, TS, KN, { nums: false, seed: 'tww' }); }, { tie: 'sym:W' });
    c.part('tw:max', function () {
      var s = 48, gb = valueGrid(S, bx[2].cx - 2 * s, TY - 2 * s, s, MAP_A, { color: nucColor, top: 5, seed: 'twm' });
      frame(S, gb.cell(MAX_A.r, MAX_A.c), { color: 'a1', w: 7, seed: 'twmf' });
    }, { tie: 'sym:max' });
    c.part('tw:e', function () { L.num(S, fmt(E_A[0], 0), bx[0].cx, TY, { size: 170, color: 'a2', seed: 'twe' }); }, { tie: 'sym:e' });
    var BY = 830;
    c.part('tm:x', function () { L.label(S, 'window', bx[5].cx, BY, { size: 48, caps: false }); }, { tie: 'sym:x' });
    c.part('tm:W', function () { L.label(S, 'kernel', bx[3].cx, BY, { size: 48, caps: false }); }, { tie: 'sym:W' });
    c.part('tm:max', function () { L.label(S, 'pooling', bx[2].cx, BY, { size: 48, caps: false }); }, { tie: 'sym:max' });
    c.part('tm:e', function () { L.label(S, 'embedding', bx[0].cx, BY, { size: 48, caps: false }); }, { tie: 'sym:e' });
  }

  /* ------------------------------------------------------------------ scene: where it breaks (darker stain) */
  var BG = { x: 90, y: 300, s: 80 };
  var PB3 = G.box(720, 220, 840, 420);
  function bx3(v) { return PB3.x + v / 10 * PB3.w; }
  function by3(v) { return PB3.b - v / 5 * PB3.h; }
  function breaks(S, c) {
    var L = F.look, d = c.v('dark', 0);
    var img = nucImg(0, 1 + d), e = embed(img, KN, KF);
    c.part('bimg', function () {
      var gb = valueGrid(S, BG.x, BG.y, BG.s, img, { color: nucColor, top: 2, wash: true, seed: 'bi' });
      digits(S, gb, img, { size: 44, d: 0, top: 2 });
    });
    c.part('bax', function () { L.axes(S, PB3, { x: { dom: [0, 10], ticks: [0, 5, 10], label: 'nucleus' }, y: { dom: [0, 5], ticks: [0, 5], label: 'fibre' } }); });
    c.part('bp:home', function () { L.disc(S, bx3(E_A[0]), by3(E_A[1]), 22, { color: 'a2', hollow: true }); });
    c.part('bp:dark', function () {
      L.disc(S, bx3(e[0]), by3(e[1]), 24, { color: 'a2' });
      L.dim(S, bx3(E_A[0]), by3(E_A[1]), bx3(E_DARK[0]), by3(E_DARK[1]), fmt(D_DARK, 2), { side: 1, off: 60, size: 56 });
    });
    c.part('bp:empty', function () {
      L.disc(S, bx3(E_EMPTY[0]), by3(E_EMPTY[1]), 22, { color: 'ink', hollow: true });
      L.dim(S, bx3(E_EMPTY[0]), by3(E_EMPTY[1]), bx3(E_A[0]), by3(E_A[1]), fmt(D_EMPTY, 2), { side: 1, off: 60, size: 56 });
    });
  }

  /* ------------------------------------------------------------------ scene: home (patch -> embedding) */
  var HOME = { x: 520, y: 540, k: 1.25 };
  function home(S, c) {
    var L = F.look, sw = c.v('sweep', 0), hb = heroBox(HOME);
    c.part('patch', function () { tissue(S, HOME); });
    c.part('sweep', function () {
      /* the kernel window travels the patch in rows, the way it slid over the pixels */
      var cells = 5, step = (2 * HALF - 180) / (cells - 1), u = sw * (cells * cells - 1), i = Math.floor(u), f = u - i;
      function at(k) { k = Math.min(cells * cells - 1, k); return [-HALF + (k % cells) * step, -HALF + Math.floor(k / cells) * step]; }
      var a = at(i), b = at(i + 1), e = ease(clamp(f / 0.5, 0, 1));
      var lx = lerp(a[0], b[0], e), ly = lerp(a[1], b[1], e);
      frame(S, G.box(HOME.x + lx * HOME.k, HOME.y + ly * HOME.k, 180 * HOME.k, 180 * HOME.k), { w: 9, seed: 'sw' });
    });
    c.part('hvec', function (q) {
      var x0 = 1330, s = 150, y0 = 540 - s;
      L.link(S, hb, G.box(x0 - 20, y0, 10, 2 * s), { color: 'ink' });
      L.block(S, x0, y0 + 6, 300, s - 12, { color: 'a2', tone: 0.3, seed: 'hv0' });
      L.block(S, x0, y0 + s + 6, 300, s - 12, { color: 'a1', tone: 0.3, seed: 'hv1' });
      L.num(S, fmt(E_A[0] * q, 0), x0 + 150, y0 + s / 2, { size: 110, seed: 'hn0' });
      L.num(S, fmt(E_A[1] * q, 0), x0 + 150, y0 + 1.5 * s, { size: 110, seed: 'hn1' });
    }, { dur: 1.0 });
  }

  /* ------------------------------------------------------------------ film */
  F.film({ id: 'embeddings', name: 'How is an image embedding formed?', voice: 'af_heart', shots: [
    { id: 'title', card: true, say: 'How does a picture of tissue become a short list of numbers?', draw: card(['Pictures', 'into numbers']) },

    { id: 'hook', scene: 'patch', draw: patch, beats: [
      { say: 'Here is a stained tissue patch from a microscope slide.', show: 'patch', focus: 'patch', cam: 'wide' },
      { say: 'The violet blobs are cell nuclei.', show: 'tag:nuc', focus: ['patch', 'tag:nuc'], cam: { on: 'tag:nuc', fit: 0.7 } },
      { say: 'The pink streaks between them are fibres.', show: 'tag:fib', focus: ['patch', 'tag:fib'], cam: 'wide' } ] },

    { id: 'ask', scene: 'ask', draw: ask, beats: [
      { say: 'A model squeezes the whole patch into a short list of numbers.', show: ['patch', 'vec'], focus: 'vec' },
      { say: 'Similar tissue should get similar numbers.', focus: ['patch', 'vec'] },
      { say: 'So how do pixels become that list?', pause: 0.6 } ] },

    { id: 'pix', scene: 'pixels', draw: pixels, beats: [
      { say: 'Look closely at one nucleus.', show: ['thumb', 'cell'], focus: 'cell' },
      { say: 'The camera only saw it as a grid of squares.', set: { px: { to: 1, over: 1.6 } } },
      { say: 'Each square holds one number: how much stain is there.', show: 'digits', focus: ['cell', 'digits'], cam: { on: 'cell', fit: 0.8 } },
      { say: 'Stain gives one, bare glass gives zero.', pause: 0.4 } ] },

    { id: 'guess', scene: 'wrong', draw: wrong, beats: [
      { say: 'First guess: just compare the pixels directly.', show: 'gA', focus: 'gA' },
      { say: 'Copy the patch, then slide the nucleus two squares right.', show: 'gM', focus: 'gM', set: { sh: { to: 2, over: 1.4, as: 'linear', after: 0.5 } } },
      { say: words(fmt(CHANGED, 0)) + ' squares now disagree.', show: 'diff', focus: ['gM', 'diff'] },
      { say: 'So the pixel distance is ' + words(fmt(PIX_MOVED, 2)) + '.', show: 'd:moved', focus: 'd:moved', pause: 0.4 } ] },
    { id: 'guess2', scene: 'wrong', draw: wrong, beats: [
      { say: 'Now compare against a completely empty patch.', hide: 'diff', show: 'gE', focus: 'gE' },
      { say: 'Its distance is only ' + words(fmt(PIX_EMPTY, 2)) + '.', show: 'd:empty', focus: 'd:empty' },
      { say: 'By raw pixels, the moved nucleus is farther than nothing at all.', focus: ['d:moved', 'd:empty'], pause: 0.8 } ] },

    { id: 'kern', scene: 'slide', draw: slide, beats: [
      { say: 'Better: ask every small window one question.', show: ['img', 'win'], focus: ['img', 'win'], cam: { on: 'img', fit: 0.75 } },
      { say: 'Does this window look like a nucleus?', show: 'kern', focus: 'kern', cam: { on: ['img', 'kern'], fit: 0.85 } },
      { say: 'The tiny plus pattern is called a kernel.', show: 'kterm', focus: 'kern' } ] },
    { id: 'dot', scene: 'slide', draw: slide, beats: [
      { say: 'Lay it on the window, multiply square by square, and add.', focus: ['win', 'kern'], cam: { on: ['win', 'kern'], fit: 0.85 } },
      { say: "That's the dot product you already know.", focus: ['win', 'kern'] },
      { say: 'Five matches, so five lands in a new map.', show: 'map', focus: 'map', cam: 'wide', pause: 0.4 } ] },
    { id: 'sweep', scene: 'slide', draw: slide, beats: [
      { say: 'Now slide the kernel over every window in turn.', hide: ['kern', 'kterm'], focus: ['win', 'map'], set: { sl: { to: M * M + 1, over: 6.5, as: 'linear' } } },
      { say: 'Each answer lands at its place in the map.', focus: 'map', cam: { on: 'map', fit: 0.55 } },
      { say: 'The books call it a feature map.', show: 'mterm', focus: 'map' } ] },
    { id: 'pool', scene: 'slide', draw: slide, beats: [
      { say: 'Then keep only the strongest match, five.', hide: ['win', 'img'], show: 'pool', focus: 'pool', cam: { on: ['mterm', 'map', 'pool'], fit: 0.85 } },
      { say: 'Keeping the strongest is called max pooling.', show: 'pterm', focus: 'pool', cam: 'wide', pause: 0.4 } ] },
    { id: 'shift', scene: 'slide', draw: slide, beats: [
      { say: 'Slide the nucleus two squares right again.', show: 'img', focus: 'img', cam: 'wide', set: { all: { to: 1, as: 'step' }, sh: { to: 2, over: 2.0, as: 'linear', after: 0.4 } } },
      { say: 'The peak walks across the map,', focus: ['map', 'pool'] },
      { say: 'but the strongest match is still five.', focus: 'pool', cam: { on: ['map', 'mterm', 'pool', 'pterm'], fit: 0.8 }, pause: 0.6 } ] },

    { id: 'two', scene: 'two', draw: twoKernels, beats: [
      { say: 'A second kernel looks for fibres: one bright stripe.', show: 'kf', focus: 'kf' },
      { say: 'Run both kernels on four patches.', show: ['tab', 'tab:0', 'tab:1', 'tab:2', 'tab:3'], focus: 'tab' },
      { say: 'The nucleus and its moved copy get the same pair.', focus: ['tab:0', 'tab:1'] },
      { say: 'Each patch is now just two numbers.', focus: 'tab', pause: 0.4 } ] },

    { id: 'space', scene: 'space', draw: space, beats: [
      { say: 'Treat the two numbers as a point.', show: ['axes', 'pt:a'], focus: 'pt:a' },
      { say: 'The moved nucleus lands on exactly the same spot.', show: 'pt:m', focus: 'pt:m', set: { mv: { to: 1, over: 1.4 } } },
      { say: 'The fibre patch sits ' + words(fmt(D_FIB, 2)) + ' away,', show: 'pt:f', focus: 'pt:f' },
      { say: 'and the empty patch sits farther still.', show: 'pt:e', focus: 'pt:e' } ] },
    { id: 'emb', scene: 'space', draw: space, beats: [
      { say: 'That point is the patch’s embedding.', show: 'eterm', focus: 'pt:a' },
      { say: 'Close points mean similar tissue.', focus: ['pt:a', 'pt:f'], pause: 0.5 } ] },

    { id: 'many', scene: 'scale', draw: scale, beats: [
      { say: 'Real models keep hundreds of kernels, not two.', show: ['slots', 'count'], focus: ['slots', 'count'], set: { n: { to: DIMS, over: 3.0, as: 'in', after: 0.3 } } },
      { say: 'So one patch becomes ' + words(fmt(DIMS, 0)) + ' numbers.', focus: 'count', pause: 0.4 } ] },
    { id: 'stack', scene: 'stack', draw: stack, beats: [
      { say: 'And they stack: early kernels find edges and blobs,', show: ['st:0', 'st:1'], focus: ['st:0', 'st:1'] },
      { say: 'later kernels find nuclei, then whole glands.', show: ['st:2', 'st:3'], focus: ['st:2', 'st:3'] } ] },

    { id: 'who', scene: 'train', draw: train, beats: [
      { say: 'But who chose the numbers inside each kernel?', show: 'tk', focus: 'tk' },
      { say: 'Start them random, and the nucleus and fibre land together.', show: ['tax', 'tp:a', 'tp:f'], focus: ['tp:a', 'tp:f'] } ] },
    { id: 'learn', scene: 'train', draw: train, beats: [
      { say: 'Training wants two crops of one patch to stay together,', focus: 'tp:a' },
      { say: 'and different tissue to move apart.', focus: ['tp:a', 'tp:f'], set: { learn: { to: 1, over: 3.2 } } },
      { say: 'Each nudge reshapes the kernels into a plus and a stripe.', focus: 'tk', cam: { on: 'tk', fit: 0.7 } },
      { say: 'The books call this contrastive learning.', show: 'cterm', focus: 'tp', cam: 'wide', pause: 0.5 } ] },

    { id: 'form', scene: 'formula', draw: formula, beats: [
      { say: 'Written down, the whole recipe is one line.', show: ['sym:e', 'sym:eq', 'sym:max', 'sym:W', 'sym:dot', 'sym:x'], focus: null },
      { say: 'x p is the window of pixels at place p.', show: ['tw:x', 'tm:x'], focus: 'sym:x' },
      { say: 'W k is kernel number k.', show: ['tw:W', 'tm:W'], focus: ['sym:W', 'sym:dot'] },
      { say: 'Max over p keeps the strongest match.', show: ['tw:max', 'tm:max'], focus: 'sym:max' },
      { say: 'And e k is entry k of the embedding.', show: ['tw:e', 'tm:e'], focus: 'sym:e', pause: 0.6 } ] },

    { id: 'break', scene: 'breaks', draw: breaks, beats: [
      { say: 'Here is our nucleus, home at five and one.', show: ['bax', 'bp:home'], focus: 'bp:home' },
      { say: 'Now a different lab stains twice as dark.', show: 'bimg', focus: 'bimg', set: { dark: { to: 1, over: 1.4, after: 0.6 } } },
      { say: 'Every match doubles, so the point jumps away.', show: 'bp:dark', focus: 'bp:dark' },
      { say: 'Same nucleus, yet as far as an empty patch.', show: 'bp:empty', focus: ['bp:dark', 'bp:empty'], pause: 0.5 },
      { say: 'It only ignores what it was built or trained to ignore.', focus: 'bimg', pause: 0.6 } ] },

    { id: 'home', scene: 'home', draw: home, beats: [
      { say: 'So, slide learned patterns over every patch of pixels,', show: ['patch', 'sweep'], focus: ['patch', 'sweep'], set: { sweep: { to: 1, over: 4.0, as: 'linear' } } },
      { say: 'keep how strongly each one appears anywhere,', focus: 'sweep' },
      { say: 'and that list of numbers is the embedding.', hide: 'sweep', show: 'hvec', focus: 'hvec', pause: 0.8 } ] },

    { id: 'end', card: true, say: 'Patterns matched, then pooled, become the embedding.', draw: card(['Match,', 'then pool']) }
  ] });
})();
