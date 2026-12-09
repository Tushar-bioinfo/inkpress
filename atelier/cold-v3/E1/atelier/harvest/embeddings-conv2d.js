/* harvested from films/embeddings.js lines 59-63 by fable harvest
   @harvest conv2d: valid 2D cross-correlation of a numeric grid (rows x cols) with a k x k kernel -> (rows-k+1) x (cols-k+1) grid
   status: proposed */
function conv2d(g, k) {
    var n = k.length, R = g.length - n + 1, C = g[0].length - n + 1, m = [];
    for (var r = 0; r < R; r++) { m.push([]); for (var c = 0; c < C; c++) { var s = 0; for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) s += g[r + i][c + j] * k[i][j]; m[r].push(s); } }
    return m;
  }
