/* harvested from films/poisson.js lines 26-37 by fable harvest
   @harvest barLayout: computes bar rectangles [{ k, val, x, y, w, h, cx, top, base }] on an L.axes scale for discrete series
   status: proposed */
function barLayout(ax, items, opts) {
    opts = opts || {};
    var fill = opts.fill || 0.72;
    var step = items.length > 1 ? Math.abs(ax.sx(items[1].k) - ax.sx(items[0].k)) : (opts.width || 60);
    var bw = opts.bw || Math.min(opts.maxW || 92, step * fill);
    var base = ax.sy(opts.base != null ? opts.base : 0);
    return items.map(function (it) {
      var top = ax.sy(it.v), cx = ax.sx(it.k);
      var h = Math.max(opts.minH || 0, base - top);
      return { k: it.k, val: it.v, x: cx - bw / 2, y: base - h, w: bw, h: h, cx: cx, top: base - h, base: base };
    });
  }
