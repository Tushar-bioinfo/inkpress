/* embeddings — "How embeddings are formed for images" (adv film, tailored to learner.json).

   question:  how does a computer turn an image's raw pixels into coordinates that capture what is inside?
   hook:      two H&E biopsy glass slides of the exact same gland shifted two pixels apart vs a third fibrous stroma slide
   wrong:     compare raw pixel intensities directly (dot product); shifting the gland drops overlap to 0 while stray fibers score 28
   toy:       three 4x4 stain-darkness tissue grids (A gland, A' shifted gland, B fibrous stroma, C second gland, D torn gland)
              with a 2x4 filter matrix W = [[1,1,1,1],[1,1,-1,-1]] over 2x2 patches, pooled by mean into 2D coordinates
   picture:   a glass H&E microscope slide splitting into four 2x2 stained tissue patches that project onto two detectors and pool to one dot
   chain:     crop (tissue splits into 2x2 patches) -> score (each patch multiplies detectors W) -> pool (vectors average into one dot) -> place (dot lands in embedding space) -> forget (swapping bottom patches keeps the same mean)
   moments:   slides: tissue gliding right inside the coverslip · raw: scan sweep hitting 0 vs 28 · patches: dual magnifier lenses comparing core vs margin · project: detector stencil sliding over patches · pool: four dots pulling inward along tethers to (6,1) · space: shifted A' flying onto A while B stays far · break: bottom two patches arc-swapping and colliding on (6,1)
   terms:     patch · weight matrix (W) · patch embedding (W p_i) · pooling (1/N sum) · image embedding (e) · embedding space
   breaks:    swapping the bottom two patches of A tears the gland diagonally into D, yet mean pooling maps D identically onto (6,1)
   remember:  image embeddings cut an image into local patches, score each patch with learned detectors, and pool those scores into meaning coordinates

   anatomy:   1. chamfered glass slide body* · 2. frosted specimen label with stipple grain · 3. square glass coverslip with edge glint* · 4. pale eosin pink stroma wash* · 5. parallel fibrous stroma streaks* · 6. clustered dark violet hematoxylin nuclei* · 7. clear glass lumen spaces
   medium:    patch extraction splits the tissue neighborhood-by-neighborhood, detector weights project pixel arrays to feature scores, and mean vectors pull along straight tethers to their centroid
   scales:    wide (three glass microscope slides on open paper) · close (4x4 pixel grid and 2x2 patch tiles) · micro (dual L.lens magnifiers revealing individual hematoxylin nuclei and eosin stroma fibers)
   doubts:    1. "why don't raw pixels work?" -> scene raw (0 overlap on A vs A', 28 on fibers B)
              2. "what is actually inside one patch?" -> scene patches (dual L.lens close-up of nuclei vs border)
              3. "what do those detector numbers mean physically?" -> scene project (W_1 = nuclei count, W_2 = top-minus-bottom edge)
              4. "how do four separate patch scores become one slide coordinate?" -> scene pool (four tethers pulling to their mean at 6, 1)
              5. "what do the symbols in the formula actually stand for in tissue?" -> scene formula (visual pixel/patch twin directly above every symbol)
              6. "does averaging patches lose anything important?" -> scene break (tearing the gland diagonally leaves the mean identical at 6, 1)
*/
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words, Geo = F.geo, K = F.kit, E = F.filmEase;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function sum(a) { return a.reduce(function (s, v) { return s + v; }, 0); }
  function cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function w0(v) { return words(fmt(v, 0)); }

  /* ---------------------------------------------------------------- computed toy numbers (4x4 stain scale 0..4) */
  var SLIDE_A = [
    [4, 4, 0, 0],
    [4, 4, 0, 0],
    [3, 3, 0, 0],
    [1, 1, 0, 0]
  ];
  var SLIDE_AP = [
    [0, 0, 4, 4],
    [0, 0, 4, 4],
    [0, 0, 3, 3],
    [0, 0, 1, 1]
  ];
  var SLIDE_B = [
    [2, 2, 2, 2],
    [0, 0, 0, 0],
    [2, 2, 2, 2],
    [0, 0, 0, 0]
  ];
  var SLIDE_C = [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [4, 4, 4, 4],
    [4, 4, 2, 2]
  ];
  var SLIDE_D = [
    [4, 4, 0, 0],
    [4, 4, 0, 0],
    [0, 0, 3, 3],
    [0, 0, 1, 1]
  ];

  var W_FILT = [
    [1, 1, 1, 1],
    [1, 1, -1, -1]
  ];

  function flatOf(g) {
    var out = [];
    for (var r = 0; r < g.length; r++) for (var c = 0; c < g[r].length; c++) out.push(g[r][c]);
    return out;
  }
  function dot(a, b) {
    var s = 0;
    for (var i = 0; i < a.length; i++) s += a[i] * b[i];
    return s;
  }
  function patchesOf(g) {
    return [
      [g[0][0], g[0][1], g[1][0], g[1][1]],
      [g[0][2], g[0][3], g[1][2], g[1][3]],
      [g[2][0], g[2][1], g[3][0], g[3][1]],
      [g[2][2], g[2][3], g[3][2], g[3][3]]
    ];
  }
  function embedOf(g) {
    var ps = patchesOf(g);
    var zs = ps.map(function (p) { return [dot(W_FILT[0], p), dot(W_FILT[1], p)]; });
    var n = zs.length;
    var e = [sum(zs.map(function (z) { return z[0]; })) / n, sum(zs.map(function (z) { return z[1]; })) / n];
    return { ps: ps, zs: zs, e: e };
  }
  function dist2(a, b) {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
  }

  var RAW_DOT_AP = dot(flatOf(SLIDE_A), flatOf(SLIDE_AP)); /* 0 */
  var RAW_DOT_B = dot(flatOf(SLIDE_A), flatOf(SLIDE_B));   /* 28 */
  var E_A = embedOf(SLIDE_A);
  var E_AP = embedOf(SLIDE_AP);
  var E_B = embedOf(SLIDE_B);
  var E_C = embedOf(SLIDE_C);
  var E_D = embedOf(SLIDE_D);
  var DIST_AAP = dist2(E_A.e, E_AP.e); /* 0 */
  var DIST_AC = dist2(E_A.e, E_C.e);   /* 1 */
  var DIST_AB = dist2(E_A.e, E_B.e);   /* ~3.6 */

  /* ---------------------------------------------------------------- domain-free harvested helper */
  /* @harvest subgridLayout: lay out a cols x rows grid of cells grouped into bCols x bRows blocks with animated inter-block separation */
  function subgridLayout(x, y, cols, rows, cell, gap, bCols, bRows, bGap) {
    var g = gap || 0, bcN = bCols || cols, brN = bRows || rows, bg = bGap || 0;
    var cells = [], blocks = [], bMap = {};
    var nBC = Math.ceil(cols / bcN), nBR = Math.ceil(rows / brN);
    for (var br = 0; br < nBR; br++) {
      for (var bc = 0; bc < nBC; bc++) {
        var bi = br * nBC + bc;
        bMap[bi] = { br: br, bc: bc, bi: bi, minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
      }
    }
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var brIdx = Math.floor(r / brN), bcIdx = Math.floor(c / bcN), bIdx = brIdx * nBC + bcIdx;
        var cx = x + c * (cell + g) + bcIdx * bg;
        var cy = y + r * (cell + g) + brIdx * bg;
        var item = { r: r, c: c, br: brIdx, bc: bcIdx, bi: bIdx, x: cx, y: cy, w: cell, h: cell, cx: cx + cell / 2, cy: cy + cell / 2 };
        cells.push(item);
        var bm = bMap[bIdx];
        if (cx < bm.minX) bm.minX = cx;
        if (cy < bm.minY) bm.minY = cy;
        if (cx + cell > bm.maxX) bm.maxX = cx + cell;
        if (cy + cell > bm.maxY) bm.maxY = cy + cell;
      }
    }
    var fullMinX = Infinity, fullMinY = Infinity, fullMaxX = -Infinity, fullMaxY = -Infinity;
    for (var k = 0; k < nBR * nBC; k++) {
      var m = bMap[k];
      if (m.minX === Infinity) continue;
      var bx = Geo.box(m.minX, m.minY, m.maxX - m.minX, m.maxY - m.minY);
      bx.br = m.br; bx.bc = m.bc; bx.bi = m.bi;
      blocks.push(bx);
      if (bx.x < fullMinX) fullMinX = bx.x;
      if (bx.y < fullMinY) fullMinY = bx.y;
      if (bx.r > fullMaxX) fullMaxX = bx.r;
      if (bx.b > fullMaxY) fullMaxY = bx.b;
    }
    return { cells: cells, blocks: blocks, box: Geo.box(fullMinX, fullMinY, fullMaxX - fullMinX, fullMaxY - fullMinY) };
  }

  /* ---------------------------------------------------------------- reusable adv hero: H&E tissue cell, slide, and tile */
  function scaleOf(P) {
    var u = P([[0, 0], [1, 0]]);
    return Math.hypot(u[1][0] - u[0][0], u[1][1] - u[0][1]);
  }
  function rectPts(x, y, w, h) {
    return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  }
  function chamferPts(x, y, w, h, c) {
    return [
      [x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c],
      [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c]
    ];
  }

  /* Draws one biological H&E tissue cell (0=clear glass, 1=faint pink stroma, 2=fibrous bands, 3=gland margin, 4=dense nuclei) */
  function drawTissueCell(S, P, x, y, s, val, seed, opts) {
    var L = F.look, o = opts || {}, kScale = scaleOf(P);
    function len(v) { return v * kScale; }
    var bgPts = P(rectPts(x, y, s, s));
    if (val === 0) {
      if (o.showEmpty) L.path(S, bgPts, { color: 'faint', w: Math.max(1, len(1.2)), closed: true, smooth: false, seed: seed + 'e' });
      return;
    }
    var tone = val === 1 ? 0.18 : val === 2 ? 0.22 : val === 3 ? 0.30 : 0.40;
    L.path(S, bgPts, { fill: { color: 'a1', tone: tone }, stroke: false, seed: seed + 'bg' });
    L.within(S, bgPts, function () {
      if (val === 1) {
        if (kScale > 0.45) L.texture(S, bgPts, 'grain', { color: 'a1', angle: 12, gap: len(8), w: Math.max(1, len(1.3)), seed: seed + 'g1' });
      } else if (val === 2) {
        var b1 = P(rectPts(x - 2, y + s * 0.14, s + 4, s * 0.26));
        var b2 = P(rectPts(x - 2, y + s * 0.60, s + 4, s * 0.24));
        L.path(S, b1, { fill: { color: 'a1', tone: 0.48 }, stroke: false, seed: seed + 'fb1' });
        L.path(S, b2, { fill: { color: 'a1', tone: 0.44 }, stroke: false, seed: seed + 'fb2' });
        if (kScale > 0.45) L.texture(S, bgPts, 'grain', { color: 'a1', angle: 2, gap: len(7), w: Math.max(1, len(1.4)), seed: seed + 'g2' });
        var n1 = P(Geo.ellipse(x + s * 0.32, y + s * 0.27, s * 0.20, s * 0.06, 16));
        var n2 = P(Geo.ellipse(x + s * 0.72, y + s * 0.72, s * 0.19, s * 0.055, 16));
        L.path(S, n1, { fill: 'a2', stroke: false, seed: seed + 'fn1' });
        L.path(S, n2, { fill: 'a2', stroke: false, seed: seed + 'fn2' });
      } else if (val === 3) {
        if (kScale > 0.45) L.texture(S, bgPts, 'grain', { color: 'a1', angle: -18, gap: len(7.5), w: Math.max(1, len(1.4)), seed: seed + 'g3' });
        var specs3 = [
          [0.30, 0.32, 0.17, 0.14],
          [0.68, 0.36, 0.15, 0.13],
          [0.46, 0.70, 0.14, 0.12]
        ];
        specs3.forEach(function (sp, idx) {
          var np = P(Geo.ellipse(x + s * sp[0], y + s * sp[1], s * sp[2], s * sp[3], 18));
          L.path(S, np, { fill: 'a2', stroke: false, seed: seed + 'n3' + idx });
          if (kScale > 0.85) {
            L.texture(S, np, 'contour', { color: 'paper', n: 2, gap: len(4), w: Math.max(1, len(1.1)), seed: seed + 'c3' + idx });
          }
        });
      } else if (val === 4) {
        if (kScale > 0.45) L.texture(S, bgPts, 'grain', { color: 'a1', angle: 28, gap: len(7), w: Math.max(1, len(1.5)), seed: seed + 'g4' });
        var specs4 = [
          [0.27, 0.27, 0.18, 0.16],
          [0.72, 0.28, 0.17, 0.15],
          [0.50, 0.52, 0.16, 0.15],
          [0.29, 0.75, 0.17, 0.15],
          [0.73, 0.73, 0.18, 0.16]
        ];
        specs4.forEach(function (sp, idx) {
          var np = P(Geo.ellipse(x + s * sp[0], y + s * sp[1], s * sp[2], s * sp[3], 18));
          L.path(S, np, { fill: 'a2', stroke: false, seed: seed + 'n4' + idx });
          if (kScale > 0.85) {
            var dotP = P(Geo.ellipse(x + s * (sp[0] - 0.03), y + s * (sp[1] - 0.03), s * 0.045, s * 0.045, 10));
            L.path(S, dotP, { fill: 'paper', stroke: false, seed: seed + 'p4' + idx });
          }
        });
      }
    });
  }

  /* Draws the full real glass microscope slide in local units (520 x 200 centered at 0,0) */
  function tissueSlide(S, pose, grid, opts) {
    var L = F.look, o = opts || {}, seed = o.seed || 'sl';
    return L.figure(S, o.figName || 'slide', pose, function (P) {
      var kScale = scaleOf(P);
      function len(v) { return v * kScale; }
      var glass = P(chamferPts(-260, -100, 520, 200, 12));
      L.path(S, glass, { fill: { color: 'a2', tone: 0.07 }, color: 'a2', w: Math.max(1.5, len(2.5)), closed: true, smooth: false, seed: seed + 'gl' });
      /* Frosted label on left end */
      var frost = P(rectPts(-244, -84, 138, 168));
      L.path(S, frost, { fill: { color: 'a1', tone: 0.14 }, color: 'a2', w: Math.max(1, len(1.8)), closed: true, smooth: false, seed: seed + 'fr' });
      if (kScale > 0.5) L.texture(S, frost, 'stipple', { color: 'a2', gap: len(11), size: Math.max(1, len(1.6)), grade: 0.65, seed: seed + 'st' });
      L.path(S, P([[-226, -34], [-134, -34]]), { color: 'a2', w: Math.max(1.5, len(3.5)), seed: seed + 'l1' });
      L.path(S, P([[-226, -6], [-156, -6]]), { color: 'a2', w: Math.max(1.2, len(2.5)), seed: seed + 'l2' });
      L.path(S, P([[-226, 22], [-144, 22]]), { color: 'a1', w: Math.max(1.2, len(2.5)), seed: seed + 'l3' });
      /* Center glass coverslip holding the 4x4 tissue section */
      var csX = -40, csY = -88, csS = 176, cellS = csS / 4;
      var cov = P(rectPts(csX, csY, csS, csS));
      L.path(S, cov, { fill: 'paper', stroke: false, seed: seed + 'cp' });
      L.within(S, cov, function () {
        var shiftPx = (o.shiftCells || 0) * cellS;
        for (var r = 0; r < 4; r++) {
          for (var c = 0; c < 4; c++) {
            drawTissueCell(S, P, csX + c * cellS + shiftPx, csY + r * cellS, cellS, grid[r][c], seed + r + '-' + c, { showEmpty: false });
          }
        }
        if (o.patchLines) {
          L.path(S, P([[csX + csS / 2, csY], [csX + csS / 2, csY + csS]]), { color: 'a2', w: Math.max(1, len(2)), dash: [6, 6], seed: seed + 'pv' });
          L.path(S, P([[csX, csY + csS / 2], [csX + csS, csY + csS / 2]]), { color: 'a2', w: Math.max(1, len(2)), dash: [6, 6], seed: seed + 'ph' });
        }
      });
      L.path(S, cov, { color: 'a2', w: Math.max(1.5, len(2.4)), closed: true, smooth: false, seed: seed + 'cb' });
      L.shine(S, glass, { light: 135, kind: 'rim', size: Math.max(2, len(3.5)) });
      if (kScale > 0.65) L.shine(S, cov, { light: 135, kind: 'glint', size: Math.max(6, len(12)) });
    });
  }

  /* Draws a square tissue tile (either 4x4 or a 2x2 sub-patch) centered at (0,0) in local units */
  function tissueTile(S, pose, grid, opts) {
    var L = F.look, o = opts || {}, seed = o.seed || 'tl', nR = grid.length, nC = grid[0].length;
    var side = o.side || 240, cellS = side / Math.max(nR, nC);
    return L.figure(S, o.figName || 'tile', pose, function (P) {
      var kScale = scaleOf(P);
      function len(v) { return v * kScale; }
      var x0 = -(nC * cellS) / 2, y0 = -(nR * cellS) / 2;
      var boxPts = P(rectPts(x0, y0, nC * cellS, nR * cellS));
      L.path(S, boxPts, { fill: 'paper', stroke: false, seed: seed + 'tp' });
      L.within(S, boxPts, function () {
        for (var r = 0; r < nR; r++) {
          for (var c = 0; c < nC; c++) {
            drawTissueCell(S, P, x0 + c * cellS, y0 + r * cellS, cellS, grid[r][c], seed + r + '-' + c, { showEmpty: o.showEmpty !== false });
          }
        }
        if (o.pixelLines) {
          for (var i = 1; i < nC; i++) L.path(S, P([[x0 + i * cellS, y0], [x0 + i * cellS, y0 + nR * cellS]]), { color: 'faint', w: Math.max(1, len(1.3)), seed: seed + 'gv' + i });
          for (var j = 1; j < nR; j++) L.path(S, P([[x0, y0 + j * cellS], [x0 + nC * cellS, y0 + j * cellS]]), { color: 'faint', w: Math.max(1, len(1.3)), seed: seed + 'gh' + j });
        }
      });
      L.path(S, boxPts, { color: o.borderColor || 'a2', w: Math.max(1.5, len(o.borderW || 3)), closed: true, smooth: false, seed: seed + 'bd' });
    });
  }

  function card(lines, size) { return function (S) { F.look.card(S, lines, { size: size }); }; }

  /* Helper: plain 4x4 numeric matrix (uses subgridLayout; NO L.figure, so numbers sit cleanly inside washed blocks) */
  function drawNumGrid(S, grid, x, y, cell, gap, seed, opts) {
    var L = F.look, o = opts || {};
    var lay = subgridLayout(x, y, 4, 4, cell, gap, 2, 2, o.bGap || 0);
    lay.cells.forEach(function (cl, idx) {
      var v = grid[cl.r][cl.c];
      var tone = v === 0 ? 0.05 : 0.07 + v * 0.032;
      L.block(S, cl.x, cl.y, cl.w, cl.h, { color: v === 0 ? 'a2' : 'a1', tone: tone, seed: seed + idx });
      L.label(S, fmt(v, 0), cl.cx, cl.cy, { size: o.numSize || 46, color: 'a2', caps: false });
    });
    return lay;
  }

  /* ================================================================ scene "slides": wide real glass slides */
  function slidesScene(S, c) {
    var L = F.look, sh = c.v('shift', 0);
    var pA = { x: 520, y: 310, k: 1.26 }, pAP = { x: 1400, y: 310, k: 1.26 }, pB = { x: 960, y: 745, k: 1.26 };
    c.part('slide:a', function () {
      var bx = tissueSlide(S, pA, SLIDE_A, { seed: 'sa', patchLines: false });
      L.label(S, 'SLIDE A  (GLAND)', bx.cx, bx.b + 48, { size: 44, color: 'a2' });
    });
    c.part('slide:ap', function () {
      var bx = tissueSlide(S, pAP, SLIDE_A, { seed: 'sap', shiftCells: sh * 2 });
      L.label(S, 'SLIDE A′  (SHIFTED)', bx.cx, bx.b + 48, { size: 44, color: 'a2' });
    });
    c.part('slide:b', function () {
      var bx = tissueSlide(S, pB, SLIDE_B, { seed: 'sb' });
      L.label(S, 'SLIDE B  (FIBERS)', bx.cx, bx.b + 48, { size: 44, color: 'a2' });
    });
  }

  /* ================================================================ scene "raw": wrong guess — pixel dot product */
  var RAW_CELL = 104, RAW_GAP = 10, RAW_W = 4 * RAW_CELL + 3 * RAW_GAP;
  var RAW_LX = 510 - RAW_W / 2, RAW_RX = 1410 - RAW_W / 2, RAW_Y = 340;
  function rawScene(S, c) {
    var L = F.look, s1 = c.v('scan1', 0), s2 = c.v('scan2', 0);
    c.part('badge:a', function () {
      var bx = tissueTile(S, { x: 400, y: 185, k: 0.56 }, SLIDE_A, { seed: 'rba', pixelLines: true });
      L.label(S, 'SLIDE A', bx.r + 36, bx.cy, { size: 46, color: 'a2', anchor: 'start' });
    });
    c.part('badge:ap', function () {
      var bx = tissueTile(S, { x: 1300, y: 185, k: 0.56 }, SLIDE_AP, { seed: 'rbap', pixelLines: true });
      L.label(S, 'SLIDE A′', bx.r + 36, bx.cy, { size: 46, color: 'a2', anchor: 'start' });
    });
    c.part('badge:b', function () {
      var bx = tissueTile(S, { x: 1300, y: 185, k: 0.56 }, SLIDE_B, { seed: 'rbb', pixelLines: true });
      L.label(S, 'SLIDE B', bx.r + 36, bx.cy, { size: 46, color: 'a2', anchor: 'start' });
    });
    c.part('grid:a', function () { drawNumGrid(S, SLIDE_A, RAW_LX, RAW_Y, RAW_CELL, RAW_GAP, 'rga'); });
    c.part('grid:ap', function () { drawNumGrid(S, SLIDE_AP, RAW_RX, RAW_Y, RAW_CELL, RAW_GAP, 'rgap'); });
    c.part('grid:b', function () { drawNumGrid(S, SLIDE_B, RAW_RX, RAW_Y, RAW_CELL, RAW_GAP, 'rgb'); });
    c.part('scan', function () {
      var layL = subgridLayout(RAW_LX, RAW_Y, 4, 4, RAW_CELL, RAW_GAP);
      var layR = subgridLayout(RAW_RX, RAW_Y, 4, 4, RAW_CELL, RAW_GAP);
      var st = K.steps(s1, 16), cl = layL.cells[st.i], cr = layR.cells[st.i];
      L.path(S, rectPts(cl.x - 4, cl.y - 4, cl.w + 8, cl.h + 8), { color: 'a1', w: 7, closed: true, smooth: false, seed: 'scl1' });
      L.path(S, rectPts(cr.x - 4, cr.y - 4, cr.w + 8, cr.h + 8), { color: 'a1', w: 7, closed: true, smooth: false, seed: 'scr1' });
    });
    c.part('scan2', function () {
      var layL = subgridLayout(RAW_LX, RAW_Y, 4, 4, RAW_CELL, RAW_GAP);
      var layR = subgridLayout(RAW_RX, RAW_Y, 4, 4, RAW_CELL, RAW_GAP);
      var st = K.steps(s2, 16), cl = layL.cells[st.i], cr = layR.cells[st.i];
      L.path(S, rectPts(cl.x - 4, cl.y - 4, cl.w + 8, cl.h + 8), { color: 'a1', w: 7, closed: true, smooth: false, seed: 'scl2' });
      L.path(S, rectPts(cr.x - 4, cr.y - 4, cr.w + 8, cr.h + 8), { color: 'a1', w: 7, closed: true, smooth: false, seed: 'scr2' });
    });
    c.part('raw:zero', function () {
      L.num(S, fmt(RAW_DOT_AP, 0), 960, 520, { size: 220, color: 'a1' });
      L.label(S, 'DOT PRODUCT', 960, 690, { size: 44, color: 'a2' });
    });
    c.part('raw:b', function () {
      var val = Math.round(RAW_DOT_B * clamp(s2 * 1.1, 0, 1));
      L.num(S, fmt(val, 0), 960, 520, { size: 220, color: 'a1' });
      L.label(S, 'DOT PRODUCT', 960, 690, { size: 44, color: 'a2' });
    });
  }

  /* ================================================================ scene "patches": split into 2x2 + dual L.lens */
  function patchesScene(S, c) {
    var L = F.look, sp = c.v('split', 0);
    var cell = 110, bGap = 76 * sp;
    var wTot = 4 * cell + bGap, x0 = 960 - wTot / 2, y0 = 540 - wTot / 2;
    var lay = subgridLayout(x0, y0, 4, 4, cell, 0, 2, 2, bGap);
    var pGrids = patchesOf(SLIDE_A).map(function (p) { return [[p[0], p[1]], [p[2], p[3]]]; });
    c.part('tile', function () {
      lay.blocks.forEach(function (bk, i) {
        tissueTile(S, { x: bk.cx, y: bk.cy, k: 1.0 }, pGrids[i], { side: 2 * cell, seed: 'pt' + i, figName: 'ptile' + i, pixelLines: true, borderColor: 'a2', borderW: 3 });
      });
    });
    c.part('tpatch', function () {
      L.term(S, 'patch', 960, lay.box.b + 90, { size: 56 });
    });
    /* Dual L.lens magnifying Patch 1 (TL) and Patch 3 (BL); vector numbers sit cleanly outside lenses */
    var p0 = lay.blocks[0], p2 = lay.blocks[2];
    c.part('lens:0', function () {
      L.lens(S, { at: [p0.cx, p0.cy], r: 100, to: [330, 350], R: 162 }, function (Z) {
        for (var r = 0; r < 2; r++) for (var cc = 0; cc < 2; cc++) {
          drawTissueCell(S, Z, p0.x + cc * cell, p0.y + r * cell, cell, pGrids[0][r][cc], 'lz0-' + r + '-' + cc, { showEmpty: true });
        }
      });
    });
    c.part('vec:0', function () {
      var bx = L.chip(S, '[' + E_A.ps[0].join(', ') + ']', 330, 620, { color: 'a1', tone: 0.16, size: 50, caps: false, w: 390, h: 96, seed: 'v0' });
      L.arrow(S, 330, 518, 330, bx.y - 10, { color: 'a2', w: 'data' });
      L.label(S, 'PATCH ONE', 330, bx.b + 46, { size: 42, color: 'a2' });
    });
    c.part('lens:2', function () {
      L.lens(S, { at: [p2.cx, p2.cy], r: 100, to: [1590, 690], R: 162 }, function (Z) {
        for (var r = 0; r < 2; r++) for (var cc = 0; cc < 2; cc++) {
          drawTissueCell(S, Z, p2.x + cc * cell, p2.y + r * cell, cell, pGrids[2][r][cc], 'lz2-' + r + '-' + cc, { showEmpty: true });
        }
      });
    });
    c.part('vec:2', function () {
      var bx = L.chip(S, '[' + E_A.ps[2].join(', ') + ']', 1590, 415, { color: 'a1', tone: 0.16, size: 50, caps: false, w: 390, h: 96, seed: 'v2' });
      L.arrow(S, 1590, 522, 1590, bx.b + 10, { color: 'a2', w: 'data' });
      L.label(S, 'PATCH THREE', 1590, bx.y - 44, { size: 42, color: 'a2' });
    });
  }

  /* ================================================================ scene "project": two detectors W -> 4 patch embeddings */
  var PR_CELL = 82, PR_GAP = 8, PR_BGAP = 46;
  var PR_LAY = subgridLayout(150, 330, 4, 4, PR_CELL, PR_GAP, 2, 2, PR_BGAP);
  function drawFilter2x2(S, cx, cy, vals, s, seed) {
    var L = F.look, g = 6, x0 = cx - (2 * s + g) / 2, y0 = cy - (2 * s + g) / 2;
    for (var r = 0; r < 2; r++) for (var cc = 0; cc < 2; cc++) {
      var v = vals[r * 2 + cc], x = x0 + cc * (s + g), y = y0 + r * (s + g);
      L.block(S, x, y, s, s, { color: v > 0 ? 'a1' : 'a2', tone: v > 0 ? 0.22 : 0.14, seed: seed + r + '-' + cc });
      L.label(S, v > 0 ? '+1' : '−1', x + s / 2, y + s / 2, { size: 42, color: 'a2', caps: false });
    }
    return Geo.box(x0, y0, 2 * s + g, 2 * s + g);
  }
  function projectScene(S, c) {
    var L = F.look;
    var st = c.v('stamp', 0), st2 = c.v('stamp2', 0), pDown = c.v('pDown', 0), sw3 = c.v('sweep3', 0);
    var pIdx = sw3 > 0.01 ? 1 : (pDown > 0.5 ? 2 : 0), fIdx = st2 > 0.01 && pDown < 0.01 ? 1 : 0;
    c.part('pgrid', function () {
      PR_LAY.cells.forEach(function (cl, idx) {
        var v = SLIDE_A[cl.r][cl.c];
        L.block(S, cl.x, cl.y, cl.w, cl.h, { color: v === 0 ? 'a2' : 'a1', tone: v === 0 ? 0.05 : 0.07 + v * 0.032, seed: 'pg' + idx });
        L.label(S, fmt(v, 0), cl.cx, cl.cy, { size: 42, color: 'a2', caps: false });
      });
    });
    var f0Cx = 810, f1Cx = 1110, fCy = 290;
    c.part('filt:0', function () {
      var b = drawFilter2x2(S, f0Cx, fCy, W_FILT[0], 92, 'f0');
      L.label(S, 'NUCLEI', b.cx, b.y - 38, { size: 44, color: 'a2' });
    });
    c.part('filt:1', function () {
      var b = drawFilter2x2(S, f1Cx, fCy, W_FILT[1], 92, 'f1');
      L.label(S, 'EDGE', b.cx, b.y - 38, { size: 44, color: 'a2' });
    });
    c.part('wmat', function () {
      L.label(S, 'W', 960, 118, { size: 54, color: 'a2', caps: false });
      L.term(S, 'weight matrix', 960, 455, { size: 50 });
    });
    c.part('stencil', function () {
      var bk0 = PR_LAY.blocks[0], bk2 = PR_LAY.blocks[2];
      var sx, sy, sw, sh;
      if (sw3 > 0.01) {
        var bk1 = PR_LAY.blocks[1], bk3 = PR_LAY.blocks[3];
        var cyS = bk1.cy + (bk3.cy - bk1.cy) * E(sw3);
        sx = bk1.cx; sy = cyS; sw = bk1.w + 14; sh = bk1.h + 14;
      } else if (pDown > 0.001) {
        var ud = E(clamp(pDown, 0, 1));
        sx = bk0.cx + (bk2.cx - bk0.cx) * ud;
        sy = bk0.cy + (bk2.cy - bk0.cy) * ud;
        sw = bk0.w + 14; sh = bk0.h + 14;
      } else {
        var activeF = st2 > 0.001 ? f1Cx : f0Cx;
        var activeU = E(clamp(st2 > 0.001 ? st2 : st, 0, 1));
        sx = activeF + (bk0.cx - activeF) * activeU;
        sy = fCy + (bk0.cy - fCy) * activeU;
        sw = 190 + (bk0.w + 14 - 190) * activeU;
        sh = 190 + (bk0.h + 14 - 190) * activeU;
      }
      L.path(S, rectPts(sx - sw / 2, sy - sh / 2, sw, sh), { color: 'a1', w: 7, closed: true, smooth: false, seed: 'stBox' });
      if (sw3 < 0.01) {
        var pv = E_A.ps[pIdx], wv = W_FILT[fIdx], res = E_A.zs[pIdx][fIdx];
        var terms = pv.map(function (val, ii) {
          var sign = ii === 0 ? '' : (wv[ii] > 0 ? ' + ' : ' − ');
          return sign + fmt(val, 0);
        }).join('') + ' = ' + fmt(res, 0);
        L.chip(S, terms, 960, 690, { color: 'a1', tone: 0.14, size: 46, caps: false, w: 500, h: 100, seed: 'stEq' });
      }
    });
    /* Right 2x2 grid of patch embeddings */
    var pePts = [
      [1420, 410], [1690, 410],
      [1420, 620], [1690, 620]
    ];
    E_A.zs.forEach(function (z, i) {
      c.part('pe:' + i, function () {
        L.chip(S, '(' + fmt(z[0], 0) + ', ' + fmt(z[1], 0) + ')', pePts[i][0], pePts[i][1], { color: 'a2', tone: 0.14, size: 48, caps: false, w: 230, h: 110, seed: 'pe' + i });
      });
    });
    c.part('tpe', function () {
      L.term(S, 'patch embedding', 1555, 810, { size: 52 });
    });
  }

  /* ================================================================ scene "pool": 2D plot -> mean at (6, 1) */
  var POOL_BOX = Geo.box(460, 230, 920, 590);
  function poolScene(S, c) {
    var L = F.look, pl = c.v('pool', 0), u = E(pl);
    var ax = L.axes(S, POOL_BOX, { x: { dom: [0, 16], ticks: [0, 8, 16], label: 'NUCLEI' }, y: { dom: [0, 8], ticks: [0, 4, 8], label: 'EDGE' } });
    var pts = E_A.zs.map(function (z) { return [ax.sx(z[0]), ax.sy(z[1])]; });
    var cPt = [ax.sx(E_A.e[0]), ax.sy(E_A.e[1])];
    c.part('tethers', function () {
      pts.forEach(function (p, i) {
        var curX = p[0] + (cPt[0] - p[0]) * u, curY = p[1] + (cPt[1] - p[1]) * u;
        L.line(S, p[0], p[1], curX, curY, { color: 'a1', w: 5, dash: [10, 8], seed: 'th' + i });
      });
    });
    c.part('vdots', function () {
      pts.forEach(function (p, i) {
        var curX = p[0] + (cPt[0] - p[0]) * u, curY = p[1] + (cPt[1] - p[1]) * u;
        var dx = i === 3 && u < 0.05 ? 24 : 0;
        L.disc(S, curX + dx, curY, 20, { color: 'a2', seed: 'pd' + i });
      });
      if (u < 0.15) {
        L.label(S, '(16, 0)', pts[0][0], pts[0][1] - 62, { size: 42, color: 'a2', caps: false });
        L.label(S, '(8, 4)', pts[2][0], pts[2][1] - 52, { size: 42, color: 'a2', caps: false });
        L.label(S, '(0, 0) ×2', pts[1][0] + 64, pts[1][1] - 62, { size: 42, color: 'a2', caps: false, anchor: 'start' });
      }
    });
    c.part('edot', function () {
      L.disc(S, cPt[0], cPt[1], 24, { color: 'a1', seed: 'ed' });
      var lb = L.label(S, '(' + fmt(E_A.e[0], 0) + ', ' + fmt(E_A.e[1], 0) + ')', 1140, 420, { size: 58, color: 'a2', caps: false });
      L.link(S, Geo.box(cPt[0] - 24, cPt[1] - 24, 48, 48), lb, { color: 'a2', bend: 0.12 });
    });
    c.part('tpool', function () { L.term(S, 'pooling', 920, 120, { size: 54 }); });
    c.part('temb', function () { L.term(S, 'image embedding', 1140, 320, { size: 50 }); });
  }

  /* ================================================================ scene "space": A', C, B in 2D embedding space */
  var SP_BOX = Geo.box(720, 210, 780, 640);
  function spaceScene(S, c) {
    var L = F.look, fAp = E(c.v('flyAp', 0)), fC = E(c.v('flyC', 0)), fB = E(c.v('flyB', 0));
    var ax = L.axes(S, SP_BOX, { measure: true, x: { dom: [0, 8], ticks: [0, 4, 8], label: 'NUCLEI' }, y: { dom: [0, 6], ticks: [0, 3, 6], label: 'EDGE' } });
    c.part('axes', function () {
      L.axes(S, SP_BOX, { x: { dom: [0, 8], ticks: [0, 4, 8], label: 'NUCLEI' }, y: { dom: [0, 6], ticks: [0, 3, 6], label: 'EDGE' } });
    });
    var prevPos = { x: 350, y: 470, k: 1.35 };
    c.part('prev:ap', function () {
      var bx = tissueTile(S, prevPos, SLIDE_AP, { seed: 'spap', pixelLines: true });
      L.label(S, 'SLIDE A′', bx.cx, bx.b + 46, { size: 46, color: 'a2' });
    });
    c.part('prev:c', function () {
      var bx = tissueTile(S, prevPos, SLIDE_C, { seed: 'spc', pixelLines: true });
      L.label(S, 'SLIDE C', bx.cx, bx.b + 46, { size: 46, color: 'a2' });
    });
    c.part('prev:b', function () {
      var bx = tissueTile(S, prevPos, SLIDE_B, { seed: 'spb', pixelLines: true });
      L.label(S, 'SLIDE B', bx.cx, bx.b + 46, { size: 46, color: 'a2' });
    });
    var pA = [ax.sx(E_A.e[0]), ax.sy(E_A.e[1])];
    var pAP = [ax.sx(E_AP.e[0]), ax.sy(E_AP.e[1])];
    var pC = [ax.sx(E_C.e[0]), ax.sy(E_C.e[1])];
    var pB = [ax.sx(E_B.e[0]), ax.sy(E_B.e[1])];
    c.part('pt:a', function () {
      L.disc(S, pA[0], pA[1], 22, { color: 'a2', seed: 'spa' });
      L.label(S, 'A', pA[0], pA[1] - 110, { size: 46, color: 'a2', caps: false });
    });
    c.part('pt:ap', function () {
      var x = prevPos.x + (pAP[0] - prevPos.x) * fAp, y = prevPos.y + (pAP[1] - prevPos.y) * fAp - Math.sin(fAp * Math.PI) * 90;
      L.disc(S, x, y, 28, { color: 'a1', hollow: true, seed: 'spapD' });
      if (fAp > 0.85) L.label(S, 'A′', pAP[0] - 134, pAP[1], { size: 46, color: 'a2', caps: false, anchor: 'end' });
    });
    c.part('pt:c', function () {
      var x = prevPos.x + (pC[0] - prevPos.x) * fC, y = prevPos.y + (pC[1] - prevPos.y) * fC - Math.sin(fC * Math.PI) * 90;
      L.disc(S, x, y, 22, { color: 'a2', seed: 'spcD' });
      if (fC > 0.85) L.label(S, 'C', pC[0] + 92, pC[1], { size: 46, color: 'a2', caps: false, anchor: 'start' });
    });
    c.part('pt:b', function () {
      var x = prevPos.x + (pB[0] - prevPos.x) * fB, y = prevPos.y + (pB[1] - prevPos.y) * fB - Math.sin(fB * Math.PI) * 90;
      L.disc(S, x, y, 22, { color: 'a1', seed: 'spbD' });
      if (fB > 0.85) L.label(S, 'B  (4, 4)', pB[0] - 32, pB[1] - 48, { size: 44, color: 'a2', caps: false, anchor: 'end' });
    });
    c.part('distb', function () {
      L.line(S, pA[0], pA[1], pB[0], pB[1], { color: 'a1', w: 5, dash: [10, 8], seed: 'dbL' });
      L.label(S, fmt(DIST_AB, 1), (pA[0] + pB[0]) / 2 + 86, (pA[1] + pB[1]) / 2 - 22, { size: 46, color: 'a2', caps: false, anchor: 'start' });
    });
    c.part('cluster', function () {
      var cx = (pA[0] + pC[0]) / 2, cy = pA[1];
      L.path(S, Geo.ellipse(cx, cy, 108, 52, 36), { color: 'a1', w: 5, dash: [10, 8], closed: true, seed: 'clRing' });
    });
    c.part('tspace', function () { L.term(S, 'embedding space', 1110, 120, { size: 54 }); });
  }

  /* ================================================================ scene "formula": visual tissue twins above symbols */
  var FS = 130, FY = 570, PICY = 225;
  var FL = ['\\mathbf{e}', '='], FR = ['\\frac{1}{N}', '\\sum_{i}', 'W', '\\mathbf{p}_i'];
  var FKEYS = ['frac', 'sum', 'w', 'p'];
  var FTERMS = { p: 'patch', w: 'weight matrix', wp: 'patch embedding', pool: 'pooling', e: 'image embedding' };
  function formulaMini(S, key, cx, cy) {
    var L = F.look;
    if (key === 'p') {
      var g0 = patchesOf(SLIDE_A)[0];
      tissueTile(S, { x: cx, y: cy, k: 0.78 }, [[g0[0], g0[1]], [g0[2], g0[3]]], { seed: 'fmp', figName: 'fmP', pixelLines: true });
    } else if (key === 'w') {
      drawFilter2x2(S, cx - 82, cy, W_FILT[0], 54, 'fmw0');
      drawFilter2x2(S, cx + 82, cy, W_FILT[1], 54, 'fmw1');
    } else if (key === 'wp') {
      L.chip(S, '(' + fmt(E_A.zs[0][0], 0) + ', ' + fmt(E_A.zs[0][1], 0) + ')', cx, cy, { color: 'a2', tone: 0.14, size: 52, caps: false, w: 230, h: 110, seed: 'fmwp' });
    } else if (key === 'pool') {
      var offs = [[-70, -35], [70, -35], [-55, 45], [55, 45]];
      offs.forEach(function (of, idx) {
        L.line(S, cx + of[0], cy + of[1], cx, cy, { color: 'a1', w: 4, dash: [8, 6], seed: 'fmpl' + idx });
        L.disc(S, cx + of[0], cy + of[1], 14, { color: 'a2', seed: 'fmpd' + idx });
      });
      L.disc(S, cx, cy, 20, { color: 'a1', seed: 'fmpc' });
    } else if (key === 'e') {
      var bx = Geo.box(cx - 110, cy - 75, 220, 150);
      L.line(S, bx.x, bx.b, bx.r, bx.b, { color: 'a2', w: 4, seed: 'fmeX' });
      L.line(S, bx.x, bx.y, bx.x, bx.b, { color: 'a2', w: 4, seed: 'fmeY' });
      L.disc(S, cx + 24, cy + 16, 18, { color: 'a1', seed: 'fmeD' });
      L.disc(S, cx - 34, cy - 26, 14, { color: 'a2', seed: 'fmeB' });
    }
  }
  function formulaScene(S, c) {
    var L = F.look;
    var l0 = L.eqRow(S, FL, 0, FY, { size: FS }), r0 = L.eqRow(S, FR, 0, FY, { size: FS });
    var wl = l0[l0.length - 1].box.r - l0[0].box.x, wr = r0[r0.length - 1].box.r - r0[0].box.x;
    var gap = FS * 0.25, tot = wl + gap + wr, x0 = 960 - tot / 2;
    var lr = L.eqRow(S, FL, x0 + wl / 2, FY, { size: FS });
    var rr = L.eqRow(S, FR, x0 + wl + gap + wr / 2, FY, { size: FS });
    var boxes = { e: lr[0].box, eq: lr[1].box };
    FKEYS.forEach(function (k, i) { boxes[k] = rr[i].box; });
    boxes.wp = L.union(boxes.w, boxes.p);
    boxes.pool = L.union(boxes.frac, boxes.sum);
    var bot = Math.max(boxes.e.b, boxes.frac.b, boxes.sum.b, boxes.p.b);
    ['e', 'w', 'p', 'wp', 'pool'].forEach(function (k) {
      c.part('eq:m:' + k, function () { L.mark(S, boxes[k], { pad: 14, seed: 'fm' + k }); });
      c.part('eq:p:' + k, function () { formulaMini(S, k, boxes[k].cx, PICY); });
      c.part('eq:n:' + k, function () { L.term(S, FTERMS[k], boxes[k].cx, bot + 115, { size: 54 }); });
    });
    c.part('eq:t:e', function () { lr[0].draw(); });
    c.part('eq:t:eq', function () { lr[1].draw(); });
    FKEYS.forEach(function (k, i) { c.part('eq:t:' + k, function () { rr[i].draw(); }); });
  }

  /* ================================================================ scene "break": swapping bottom patches keeps (6, 1) */
  var BR_BOX = Geo.box(900, 210, 680, 640);
  function breakScene(S, c) {
    var L = F.look, tr = E(c.v('tear', 0)), flD = E(c.v('flyD', 0));
    var cell = 92, bGap = 52;
    var lay = subgridLayout(450 - (4 * cell + bGap) / 2, 540 - (4 * cell + bGap) / 2, 4, 4, cell, 0, 2, 2, bGap);
    var pGrids = patchesOf(SLIDE_A).map(function (p) { return [[p[0], p[1]], [p[2], p[3]]]; });
    c.part('tear', function () {
      var b0 = lay.blocks[0], b1 = lay.blocks[1], b2 = lay.blocks[2], b3 = lay.blocks[3];
      var tw2 = K.tweenBox(b2, b3, tr, [0, 70]);
      var tw3 = K.tweenBox(b3, b2, tr, [0, -70]);
      tissueTile(S, { x: b0.cx, y: b0.cy, k: 1.0 }, pGrids[0], { side: 2 * cell, seed: 'bt0', figName: 'bt0', pixelLines: true });
      tissueTile(S, { x: b1.cx, y: b1.cy, k: 1.0 }, pGrids[1], { side: 2 * cell, seed: 'bt1', figName: 'bt1', pixelLines: true });
      tissueTile(S, { x: tw2.cx, y: tw2.cy, k: 1.0 }, pGrids[2], { side: 2 * cell, seed: 'bt2', figName: 'bt2', pixelLines: true });
      tissueTile(S, { x: tw3.cx, y: tw3.cy, k: 1.0 }, pGrids[3], { side: 2 * cell, seed: 'bt3', figName: 'bt3', pixelLines: true });
      L.label(S, tr > 0.5 ? 'SLIDE D  (TORN)' : 'SLIDE A  (INTACT)', lay.box.cx, lay.box.y - 54, { size: 46, color: 'a2' });
    });
    var ax = L.axes(S, BR_BOX, { measure: true, x: { dom: [0, 8], ticks: [0, 4, 8], label: 'NUCLEI' }, y: { dom: [0, 6], ticks: [0, 3, 6], label: 'EDGE' } });
    var pA = [ax.sx(E_A.e[0]), ax.sy(E_A.e[1])];
    c.part('map', function () {
      L.axes(S, BR_BOX, { x: { dom: [0, 8], ticks: [0, 4, 8], label: 'NUCLEI' }, y: { dom: [0, 6], ticks: [0, 3, 6], label: 'EDGE' } });
      L.disc(S, pA[0], pA[1], 22, { color: 'a2', seed: 'bma' });
      L.label(S, 'A', pA[0] - 92, pA[1] - 78, { size: 46, color: 'a2', caps: false, anchor: 'end' });
    });
    c.part('pt:d', function () {
      var sx = lay.box.cx, sy = lay.box.cy;
      var x = sx + (pA[0] - sx) * flD, y = sy + (pA[1] - sy) * flD - Math.sin(flD * Math.PI) * 90;
      L.disc(S, x, y, 28, { color: 'a1', hollow: true, seed: 'bmd' });
      if (flD > 0.85) L.label(S, 'D  (' + fmt(E_D.e[0], 0) + ', ' + fmt(E_D.e[1], 0) + ')', pA[0] + 94, pA[1] - 78, { size: 46, color: 'a2', caps: false, anchor: 'start' });
    });
    c.part('clash', function () {
      L.arc(S, pA[0], pA[1], 44, 0, 355, { color: 'a1', w: 6, dash: [10, 8], seed: 'cl1' });
      L.arc(S, pA[0], pA[1], 72, 0, 355, { color: 'a1', w: 4, dash: [8, 10], seed: 'cl2' });
    });
  }

  /* ================================================================ scene "home": real slides brought home */
  function homeScene(S, c) {
    var L = F.look;
    c.part('slides:a', function () {
      var bx = tissueSlide(S, { x: 560, y: 310, k: 1.05 }, SLIDE_A, { seed: 'ha' });
      L.label(S, 'SLIDE A', bx.x - 30, bx.cy, { size: 44, color: 'a2', anchor: 'end' });
    });
    c.part('slides:ap', function () {
      var bx = tissueSlide(S, { x: 560, y: 740, k: 1.05 }, SLIDE_AP, { seed: 'hap' });
      L.label(S, 'SLIDE A′', bx.x - 30, bx.cy, { size: 44, color: 'a2', anchor: 'end' });
    });
    c.part('slides:b', function () {
      var bx = tissueSlide(S, { x: 1420, y: 525, k: 1.05 }, SLIDE_B, { seed: 'hb' });
      L.label(S, 'SLIDE B', bx.cx, bx.b + 44, { size: 44, color: 'a2' });
    });
    c.part('link:pair', function () {
      L.link(S, Geo.box(500, 420, 120, 30), Geo.box(500, 620, 120, 30), { color: 'a2', bend: 0 });
      L.label(S, 'DIST ' + fmt(DIST_AAP, 0), 600, 525, { size: 46, color: 'a2', anchor: 'start' });
    });
    c.part('link:far', function () {
      L.line(S, 860, 525, 1120, 525, { color: 'a1', w: 5, dash: [12, 10], seed: 'hfl' });
      L.label(S, 'DIST ' + fmt(DIST_AB, 1), 990, 470, { size: 46, color: 'a2' });
    });
  }

  /* ================================================================ film & beat sheet */
  F.film({
    id: 'embeddings',
    name: 'How embeddings are formed for images',
    voice: 'af_heart',
    shots: [
      { id: 'title', card: true, draw: card(['Image', 'embeddings'], 240),
        say: 'Suppose a computer tries to match stained tissue slides by content.' },

      /* ---- slides: real microscope slides ---- */
      { id: 'hook', scene: 'slides', draw: slidesScene, beats: [
        { say: 'Here is a biopsy slide with a dark gland on the left.', show: 'slide:a', focus: 'slide:a', cam: { on: 'slide:a', z: 1.75 } },
        { say: 'Slide the same gland two pixels right, and it is still the same tissue.', show: 'slide:ap', set: { shift: { to: 1, over: 1.8 } }, focus: 'slide:ap', cam: { on: 'slide:ap', z: 1.92 } },
        { say: 'This third slide shows thin horizontal fibers with no gland at all.', show: 'slide:b', focus: 'slide:b', cam: 'wide' } ] },
      { id: 'question', scene: 'slides', draw: slidesScene, beats: [
        { say: 'Any fair match should pair the two glands together.', focus: ['slide:a', 'slide:ap'] },
        { say: 'So how do you turn pixels into coordinates that capture what is inside?', focus: null, pause: 0.7 } ] },

      /* ---- raw: wrong guess — raw pixel dot product ---- */
      { id: 'wrong_try', scene: 'raw', draw: rawScene, beats: [
        { say: 'A computer starts with each image as a grid of pixel numbers.', show: ['grid:a', 'badge:a'], focus: ['grid:a', 'badge:a'], cam: { on: ['grid:a', 'badge:a'], z: 1.3 } },
        { say: 'Recall the dot product: multiply matching pixels and add them up.', show: ['grid:ap', 'badge:ap', 'scan'], set: { scan1: { to: 1, over: 1.6 } }, focus: ['grid:a', 'grid:ap', 'scan'], cam: 'wide' },
        { say: 'Because the gland shifted right, matching pixels miss and give ' + w0(RAW_DOT_AP) + '.', show: 'raw:zero', focus: 'raw:zero', pause: 0.5 } ] },
      { id: 'wrong_fail', scene: 'raw', draw: rawScene, beats: [
        { say: 'Now compare the gland slide with the fibrous tissue.', hide: ['grid:ap', 'badge:ap', 'raw:zero', 'scan'], show: ['grid:b', 'badge:b'], focus: ['grid:a', 'grid:b'], cam: 'wide' },
        { say: 'Stray pixels overlap by chance, so the dot product reaches ' + w0(RAW_DOT_B) + '.', show: ['scan2', 'raw:b'], set: { scan2: { to: 1, over: 1.6 } }, focus: ['scan2', 'raw:b'] },
        { say: 'Raw pixels think fibers look closer than the exact same gland.', focus: 'raw:b', pause: 0.6 } ] },
      { id: 'predict', scene: 'raw', draw: rawScene, min: 7,
        say: 'Before we fix it, think: how do you recognise a gland wherever it sits?', hide: ['scan2', 'raw:b'], focus: ['grid:a', 'grid:b'], cam: 'wide', pause: 1.4 },

      /* ---- patches: split into 2x2 + dual L.lens ---- */
      { id: 'cut_patches', scene: 'patches', draw: patchesScene, beats: [
        { say: 'Stop reading individual pixels across the whole slide at once.', show: 'tile', focus: 'tile', cam: { on: 'tile', z: 1.35 } },
        { say: 'Instead, cut the image into small local neighbourhoods.', set: { split: { to: 1, over: 1.4 } }, focus: 'tile', cam: 'wide' },
        { say: 'The books call each neighbourhood a patch.', show: 'tpatch', focus: ['tile', 'tpatch'], pause: 0.5 } ] },
      { id: 'read_patches', scene: 'patches', draw: patchesScene, beats: [
        { say: 'Look inside patch one: four packed nuclei give this four-number vector.', hide: 'tpatch', show: ['lens:0', 'vec:0'], focus: ['lens:0', 'vec:0'] },
        { say: 'Patch three catches a gland border, dense above and pale below.', show: ['lens:2', 'vec:2'], focus: ['lens:2', 'vec:2'] },
        { say: 'Each patch holds one local pattern, regardless of where it sits.', hide: ['lens', 'vec'], focus: 'tile', pause: 0.5 } ] },

      /* ---- project: two detectors W -> 4 patch embeddings ---- */
      { id: 'filters', scene: 'project', draw: projectScene, beats: [
        { say: 'Next, score every patch against two simple pattern detectors.', show: 'filt:0', focus: 'filt:0', cam: { on: 'filt:0', z: 2.55 } },
        { say: 'The first adds all four pixels to count nuclei density.', focus: 'filt:0' },
        { say: 'The second subtracts bottom from top to detect a horizontal edge.', show: 'filt:1', focus: 'filt:1', cam: { on: 'filt', z: 2.0 } } ] },
      { id: 'score_p1', scene: 'project', draw: projectScene, beats: [
        { say: 'Slide the density detector onto patch one: four fours add to ' + w0(E_A.zs[0][0]) + '.', show: ['pgrid', 'stencil'], set: { stamp: { to: 1, over: 1.1 } }, focus: ['stencil', 'pgrid'], cam: 'wide' },
        { say: 'Slide the edge detector there: top minus bottom cancels to ' + w0(E_A.zs[0][1]) + '.', show: 'pe:0', set: { stamp2: { to: 1, over: 1.1 } }, focus: ['stencil', 'pe:0'] },
        { say: 'On patch three, density scores ' + w0(E_A.zs[2][0]) + ' and the edge scores ' + w0(E_A.zs[2][1]) + '.', set: { pDown: { to: 1, over: 1.1 } }, show: 'pe:2', focus: ['stencil', 'pe:2'] } ] },
      { id: 'score_rest', scene: 'project', draw: projectScene, beats: [
        { say: 'Both empty patches hold clear glass, so they score ' + w0(0) + ' and ' + w0(0) + '.', set: { sweep3: { to: 1, over: 0.9 } }, show: ['pe:1', 'pe:3'], focus: ['pe:1', 'pe:3'] },
        { say: 'Pack both detectors into a weight matrix, and one multiply scores all four.', hide: 'stencil', show: 'wmat', focus: ['filt', 'wmat'] } ] },
      { id: 'name_pe', scene: 'project', draw: projectScene, beats: [
        { say: 'Each two-number pair trades raw pixel coordinates for local meaning.', hide: 'wmat', focus: 'pe' },
        { say: 'The books call each pair a patch embedding.', show: 'tpe', focus: ['pe', 'tpe'], pause: 0.5 } ] },

      /* ---- pool: 4 patch embeddings -> average to (6, 1) ---- */
      { id: 'plot_patches', scene: 'pool', draw: poolScene, beats: [
        { say: 'Plot those four patch embeddings by nuclei density and edge strength.', show: 'vdots', focus: 'vdots', cam: 'wide' },
        { say: 'Each dot marks what one patch contains, without asking where it sat.', focus: 'vdots', cam: { on: [920, 510], z: 1.3 } } ] },
      { id: 'pool_mean', scene: 'pool', draw: poolScene, beats: [
        { say: 'Now average the four vectors to combine them into one slide summary.', show: 'tethers', set: { pool: { to: 1, over: 2.0 } }, focus: ['tethers', 'vdots'], cam: 'wide' },
        { say: 'The books call that averaging step pooling.', show: ['edot', 'tpool'], focus: ['edot', 'tpool'] },
        { say: 'Their balance point at ' + w0(E_A.e[0]) + ' comma ' + w0(E_A.e[1]) + ' is the image embedding.', hide: 'tpool', show: 'temb', focus: ['edot', 'temb'], pause: 0.6 } ] },

      /* ---- space: test A', C, B in 2D embedding space ---- */
      { id: 'test_shift', scene: 'space', draw: spaceScene, beats: [
        { say: 'Now test the shifted gland that broke raw pixel matching.', show: ['axes', 'pt:a'], focus: ['axes', 'pt:a'], cam: 'wide' },
        { say: 'Its patches carry the exact same scores, just in shifted slots.', show: ['prev:ap', 'pt:ap'], set: { flyAp: { to: 1, over: 1.5 } }, focus: ['prev:ap', 'pt:ap'] },
        { say: 'So it lands right on ' + w0(E_AP.e[0]) + ' comma ' + w0(E_AP.e[1]) + ', zero distance from the original.', hide: 'prev:ap', focus: ['pt:a', 'pt:ap'], cam: { on: [1120, 530], z: 1.3 }, pause: 0.5 } ] },
      { id: 'test_c_b', scene: 'space', draw: spaceScene, beats: [
        { say: 'A second gland biopsy lands right beside it at ' + w0(E_C.e[0]) + ' comma ' + w0(E_C.e[1]) + '.', show: ['prev:c', 'pt:c'], set: { flyC: { to: 1, over: 1.4 } }, focus: ['prev:c', 'pt:c'], cam: 'wide' },
        { say: 'The fibrous slide pulls high on edges and lower on density.', hide: 'prev:c', show: ['prev:b', 'pt:b'], set: { flyB: { to: 1, over: 1.4 } }, focus: ['prev:b', 'pt:b'] },
        { say: 'It lands at ' + w0(E_B.e[0]) + ' comma ' + w0(E_B.e[1]) + ', ' + words(fmt(DIST_AB, 1)) + ' units away from the glands.', show: 'distb', focus: ['pt:a', 'pt:b', 'distb'], pause: 0.6 } ] },
      { id: 'name_space', scene: 'space', draw: spaceScene, beats: [
        { say: 'Now similar tissues cluster together while different patterns sit apart.', hide: ['prev:b', 'distb'], show: 'cluster', focus: ['pt:a', 'pt:c', 'cluster'] },
        { say: 'The books call this coordinate map an embedding space.', show: 'tspace', focus: ['cluster', 'tspace'], pause: 0.6 } ] },

      /* ---- formula: visual pixel/patch twin above every symbol ---- */
      { id: 'f_open', scene: 'formula', draw: formulaScene, beats: [
        { say: 'Here is the whole pipeline written as one formula.', show: 'eq:t', focus: 'eq:t', cam: 'wide' },
        { say: 'p i is the pixel vector from one tissue patch.', show: ['eq:m:p', 'eq:p:p', 'eq:n:p'], focus: ['eq:t:p', 'eq:m:p', 'eq:p:p', 'eq:n:p'] },
        { say: 'W is the weight matrix holding our pattern detectors.', hide: ['eq:m:p', 'eq:p:p', 'eq:n:p'], show: ['eq:m:w', 'eq:p:w', 'eq:n:w'], focus: ['eq:t:w', 'eq:m:w', 'eq:p:w', 'eq:n:w'] } ] },
      { id: 'f_mid', scene: 'formula', draw: formulaScene, beats: [
        { say: 'Multiplying them produces each patch embedding.', hide: ['eq:m:w', 'eq:p:w', 'eq:n:w'], show: ['eq:m:wp', 'eq:p:wp', 'eq:n:wp'], focus: ['eq:t:w', 'eq:t:p', 'eq:m:wp', 'eq:p:wp', 'eq:n:wp'] },
        { say: 'Summing and dividing by the patch count is pooling.', hide: ['eq:m:wp', 'eq:p:wp', 'eq:n:wp'], show: ['eq:m:pool', 'eq:p:pool', 'eq:n:pool'], focus: ['eq:t:frac', 'eq:t:sum', 'eq:m:pool', 'eq:p:pool', 'eq:n:pool'] } ] },
      { id: 'f_end', scene: 'formula', draw: formulaScene, beats: [
        { say: 'And e is the finished image embedding on the map.', hide: ['eq:m:pool', 'eq:p:pool', 'eq:n:pool'], show: ['eq:m:e', 'eq:p:e', 'eq:n:e'], focus: ['eq:t:e', 'eq:m:e', 'eq:p:e', 'eq:n:e'] },
        { say: 'Every symbol stays tied directly back to its tissue patches.', hide: 'eq:m:e', focus: ['eq:t', 'eq:p:e', 'eq:n:e'], pause: 0.7 } ] },

      /* ---- break: tearing the gland diagonally -> collision on (6, 1) ---- */
      { id: 'tear_it', scene: 'break', draw: breakScene, beats: [
        { say: 'One warning before you trust simple averaging.', show: 'tear', focus: 'tear', cam: { on: 'tear', z: 1.32 } },
        { say: 'Take the intact gland and swap its bottom two patches.', set: { tear: { to: 1, over: 1.8 } }, focus: 'tear', cam: { on: 'tear', z: 1.28 } },
        { say: 'The gland now sits across opposite corners.', focus: 'tear', pause: 0.5 } ] },
      { id: 'collide', scene: 'break', draw: breakScene, beats: [
        { say: 'Yet every patch still contains the exact same local scores.', show: ['map', 'pt:d'], set: { flyD: { to: 1, over: 1.5 } }, focus: ['tear', 'pt:d'], cam: 'wide' },
        { say: 'So pooling lands the broken slide right on ' + w0(E_D.e[0]) + ' comma ' + w0(E_D.e[1]) + '.', show: 'clash', focus: ['pt:d', 'clash'] },
        { say: 'Plain pooling forgets where patches sat, so real encoders record position too.', focus: ['tear', 'clash'], pause: 0.8 } ] },

      /* ---- home & end card ---- */
      { id: 'home', scene: 'home', draw: homeScene, beats: [
        { say: 'Back on whole microscope slides, shifted glands now pair cleanly together.', show: ['slides:a', 'slides:ap', 'slides:b', 'link:pair'], focus: ['slides:a', 'slides:ap', 'link:pair'], cam: 'wide' },
        { say: 'While fibrous tissue separates by what is inside, not raw pixels.', show: 'link:far', focus: ['slides:b', 'link:far'], pause: 0.8 } ] },
      { id: 'end', card: true, draw: card(['Image', 'embeddings'], 240),
        say: 'That is how image embeddings work: patch, project, and pool into space.' }
    ]
  });
})();
