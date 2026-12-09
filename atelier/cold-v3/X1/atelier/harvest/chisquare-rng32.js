/* harvested from films/chisquare.js lines 37-44 by fable harvest
   @harvest rng32: seeded uniform [0,1) generator, rng32(seed)() — deterministic stand-in for Math.random
   status: proposed */
function rng32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
