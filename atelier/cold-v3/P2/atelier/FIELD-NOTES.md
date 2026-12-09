# Field notes

One line per friction met while making a film: `- [xN] kind | ref | at | text`. The same kind | ref again raises N.
Triage often: fix, then move the line under ## Done (or delete it). At most 80 open lines.

## Open
- [x1] kit | L.lens | poisson:zoom.1 | Calling full L.figure via Z.pose inside L.lens leaves the part bbox unclipped to the lens circle (h=2922), pulling cam:{on:'lens'} off-screen; worked around by drawing only the local rim geometry via Z(pts).
- [x1] motion | c.carry | poisson:indep2.1 | c.carry(fromBox, toBox) without explicit q replays its 1.2s glide on every subsequent shot sharing the same scene; fixed by passing scene-persisted c.v('carry', 0) driven once via set on the scene's opening shot.
