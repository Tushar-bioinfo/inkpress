# Harvest queue

Generic helpers tagged `/* @harvest name: contract */` in films, proposed for the kit. Promotion into `plugin-fable/kit/` is by human review
on a `fable/<topic>` branch only, after 2+ unrelated films (films column) prove the helper lifts craft without making films alike.

| key | status | films | source | lines | contract | check |
|---|---|---|---|---|---|---|
| chisquare:rng32 | proposed | 1 | films/chisquare.js | 37-44 | seeded uniform [0,1) generator, rng32(seed)() — deterministic stand-in for Math.random | generic |
| chisquare:rot3 | proposed | 1 | films/chisquare.js | 46-51 | rotate a 3D point [x,y,z] about axis 'x'/'y'/'z' by deg (right-handed, y up, z toward viewer) | generic |
| chisquare:cubeRoll | proposed | 1 | films/chisquare.js | 53-57 | centre [x,y] and spin (deg, CW) of a cube of edge s rolling right edge over edge on y=0, from centre x0, after rolling alpha deg (quarter-turn pivots, n <= maxQ-1) | generic |
