/* harvested from films/poisson.js lines 136-142 by fable harvest
   @harvest swapPair: two points trade places along mirrored arcs as q goes 0..1; returns [[x,y],[x,y]]
   status: proposed */
function swapPair(a, b, q, lift) {
    var e = Fable.filmEase(q), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, s = Math.sin(Math.PI * e) * lift;
    var p1 = [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e - s];
    var p2 = [b[0] + (a[0] - b[0]) * e, b[1] + (a[1] - b[1]) * e + s];
    void mx; void my;
    return [p1, p2];
  }
