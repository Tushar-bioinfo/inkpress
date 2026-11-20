# Scene brief 05 — `density` (optical density, the reference print set in motion)

Idea in one line: the more stuff in the way, the fewer photons get through, and each step of optical
density cuts the light by ten.
Driver: `c`, how much absorber is in the cuvette, which here equals the optical density (path length and
absorptivity are 1). Computed every frame: transmitted fraction `T = 10^(-c)`, `OD = c`.
Layout `split`: light travels left to right through the middle. Duration 16 s. No title.
Words on screen: at most 2 at a time (the hand note).

Geometry (all on the centre line y = 540):
- Lamp part at (210, 540), size 260, pointing right, colour c1; it draws on 0.0-0.9 and turns on at 1.5.
- Cuvette part: x 720-1200, y 280-780, wall 14 (so the liquid, the light path, runs x 734-1186: 452 px),
  open top with lips, wavy liquid surface, liquid fill in c2: `tone1` when c < 0.3, `tone2` < 0.8,
  `tone3` < 1.5, else `tone4`, offset like every fill.
- Particles: the cuvette's own `n = 30 c` (seed 1105, ink dots r 9; particle k never moves, it pops in as
  the count passes k; the first two pop in at 0.95-1.5 s).
- Detector: gauge part at (1660, 540), size 280 (its left edge, x = 1520, is where photons end), needle
  linear in T (`v = T`; T = 1 bottom-right, T = 0 bottom-left), a `tone3` c2 sweep up to the needle.
- Math labels: `I_0` (size 72) above the incoming beam at (540, 420); `I` above the outgoing beam at
  (1360, 420), and under the outgoing beam the live percent `S.label(1360, 670, <T as %>, {font:'num', size 72, c:'c1'})`
  (show 1 decimal below 10 %).
- Readout, bottom centre: math `\mathrm{OD}=` at (925, 905) size 84 anchored end, then
  `S.num(960, 905, c, {dec: 2, size: 130, c: 'c3', anchor: 'start'})`.
- Hand notes size 52 at (1550, 800), arrow to the percent.

The light is a stream of photons, not a bar. Photon i is emitted at `t_i = 1.5 + i / 14` s from x = 340
and moves right at 520 px/s in a lane `y = 540 + (S.rnd('ph'+i+':lane') - 0.5) * 120`. It is a c1 dot r 12
with a short tail. Each photon has a seeded number `u_i = S.rnd('ph'+i+':u')` in (0, 1). When it enters the
liquid (x = 734) with the value of c at that moment, its absorption depth is `d_i = -log10(u_i) / c * 452`.
If `d_i < 452` it stops at x = 734 + d_i: it vanishes there with a small expanding ring (0.25 s). Otherwise
it flies on to the detector at x = 1520 and vanishes into it. This makes the stream thin out exponentially inside the liquid
by itself; do not fake the thinning any other way.
Behind the photons, a faint beam band in c1 `tone1`: height 120 on the way in, height `max(4, 120 * T)`
on the way out.

| time | c | what happens |
|---|---|---|
| 0.0-1.5 | 0.05 | Lamp, cuvette and detector draw on. Liquid nearly clear, 1-2 particles. |
| 1.5-3.0 | 0.05 | Lamp on. Photons stream through; almost all arrive. Needle swings up. `I_0`, `I` and the percent appear. |
| 3.0-4.0 | 0.05 | The OD readout enters. |
| 4.0-9.0 | 0.05 -> 1.00 (io) | Particles pop in. Photons start dying inside the liquid. Out beam thins, needle falls, percent rolls to 10 %, OD rolls to 1.00. |
| 9.0-10.0 | 1.00 | Hold. Hand note "10x dimmer" pops beside the percent, then leaves. |
| 10.0-13.5 | 1.00 -> 2.00 (io) | Liquid goes dense. Only an occasional photon gets out. Percent 1 %, OD 2.00. Note "100x dimmer". |
| 13.5-16 | 2.00 | The formula arrives top centre (960, 168), size 84: `\mathrm{OD}=\log_{10}\dfrac{I_0}{I}`. Hold while photons keep flowing. |

In the `plate` look with the `rose` palette this scene should look like ref/optical-density-target.webp come alive.
