/* harvested from films/chisquare.js lines 53-57 by fable harvest
   @harvest cubeRoll: centre [x,y] and spin (deg, CW) of a cube of edge s rolling right edge over edge on y=0, from centre x0, after rolling alpha deg (quarter-turn pivots, n <= maxQ-1)
   status: proposed */
function cubeRoll(x0, s, alpha, maxQ) {
    var n = Math.min(Math.floor(alpha / 90), maxQ - 1), ph = (alpha - 90 * n) * Math.PI / 180, h = s / 2;
    var px = x0 + h + n * s;
    return { x: px - h * Math.cos(ph) + h * Math.sin(ph), y: h * Math.sin(ph) + h * Math.cos(ph) };
  }
