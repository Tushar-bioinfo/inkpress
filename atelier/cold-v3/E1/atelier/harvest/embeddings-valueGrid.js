/* harvested from films/embeddings.js lines 142-157 by fable harvest
   @harvest valueGrid: draw a rows x cols numeric grid as square tinted cells (tone from value) at (x, y) with pitch s; returns box + cell(r, c)
   status: flagged (domain words: cells, pitch, cell) */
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
