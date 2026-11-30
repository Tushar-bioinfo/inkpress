/* harvested from films/chisquare.js lines 57-67 by fable harvest
   @harvest histogramBins: bin numeric samples over [x0, x1] into { x0, x1, cx, count, freq, density }
   status: proposed */
function histogramBins(vals, x0, x1, width) {
    var nb = Math.max(1, Math.round((x1 - x0) / width)), n = vals.length || 1, out = [];
    for (var i = 0; i < nb; i++) out.push({ x0: x0 + i * width, x1: x0 + (i + 1) * width, cx: x0 + (i + 0.5) * width, count: 0, freq: 0, density: 0 });
    vals.forEach(function (v) {
      if (v < x0 || v > x1) return;
      var idx = Math.min(nb - 1, Math.floor((v - x0) / width));
      out[idx].count++;
    });
    out.forEach(function (b) { b.freq = b.count / n; b.density = b.freq / width; });
    return out;
  }
