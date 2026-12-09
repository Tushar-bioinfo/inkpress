/* harvested from films/embeddings.js lines 111-148 by fable harvest
   @harvest subgridLayout: lay out a cols x rows grid of cells grouped into bCols x bRows blocks with animated inter-block separation
   status: flagged (domain words: cells) */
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
