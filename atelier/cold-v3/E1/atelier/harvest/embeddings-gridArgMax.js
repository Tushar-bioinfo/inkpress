/* harvested from films/embeddings.js lines 65-69 by fable harvest
   @harvest gridArgMax: largest value of a numeric grid with its first [row, col] in reading order -> { v, r, c }
   status: proposed */
function gridArgMax(m) {
    var best = { v: -Infinity, r: 0, c: 0 };
    m.forEach(function (row, r) { row.forEach(function (v, c) { if (v > best.v) best = { v: v, r: r, c: c }; }); });
    return best;
  }
