/* harvested from films/chisquare.js lines 46-51 by fable harvest
   @harvest rot3: rotate a 3D point [x,y,z] about axis 'x'|'y'|'z' by deg (right-handed, y up, z toward viewer)
   status: proposed */
function rot3(p, axis, deg) {
    var a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), x = p[0], y = p[1], z = p[2];
    if (axis === 'x') return [x, y * c - z * s, y * s + z * c];
    if (axis === 'y') return [x * c + z * s, y, -x * s + z * c];
    return [x * c - y * s, x * s + y * c, z];
  }
