# Scene brief 02 — `excite` (motion graphic: light lifts an electron)

Idea in one line: an atom only swallows a photon whose energy matches the gap between two levels.
Driver: `lv`, the electron's level (0 = ground n=1, 1 = excited n=2). Energy shown = `mix(E1, E2, lv)`
with `E_n = -13.6 / n^2` eV, so E1 = -13.6, E2 = -3.4, gap = 10.2 (compute these, do not type them).
Layout `solo`. Duration 14 s. No title. Words on screen: 0 (energies and n are numbers / math).

Geometry: atom part at (900, 540): `S.part('atom', 900, 540, 0, {orbits: [165, 345], er, ea, nr: 46, r: 24,
ow: 'mark', trail, spin: 1})`. Nucleus c2 (bold disc, offset fill, highlight tick); ground orbit r1 = 165 solid
ink, outer orbit r2 = 345 dashed mute, both mark width. Electron: c1 disc r 24 with a tapering trail along its
orbit, `trail = mix(w1, w2, lv) * 0.2` degrees (longer when it moves fast). It draws on 0.0-1.2 (`draw`).
Lamp part at (190, 540), size 260, pointing right.
Ladder part at x = 1610 (`S.part('ladder', 1610, 0, 0, {levels: [{y: 820, math: 'n=1'}, {y: 470, math: 'n=2'}],
at: lv, w: 220, size: 64, c: 'c1'})`): one rail, rungs 220 wide, math labels size 64 left of the rungs, the
rider dot at `lv`. n=2 sits at y = 470 so photon C's path and label stay clear of it.
Readout under the ladder: `S.num(1610, 945, E, {dec: 1, unit: 'eV', size: 130, c: 'c1'})`.
Photons: part `photon`, len 230, amp 34, wavelength inversely proportional to energy (58 px for the gap
energy, 58 * 10.2 / 6.0 for 6.0 eV); energy label `S.math` size 60 riding 100 px above.

Electron angle (degrees, clockwise on screen, pure function of t): fast speed w1 = 315 deg/s on n=1,
slow speed w2 = w1 / 8 on n=2 (Bohr: period grows as n^3). It must be at 180 deg (left of the nucleus,
at (735, 540)) at t = 6.4. Write the angle as a piecewise integral so it is continuous.

| time | what happens |
|---|---|
| 0.0-1.2 | Nucleus pops, ground orbit draws on, outer orbit draws on dashed. Electron already orbiting. |
| 1.2-1.8 | Lamp slides in from the left. |
| 2.0-3.8 | Lamp flashes (c4, weak). Photon A (colour c4, label `6.0 eV` size 60 riding above it) flies along y = 540 from x = 400 across the whole stage and out the right edge. It passes straight through the atom. Nothing reacts. |
| 4.2-4.6 | Lamp flashes again, brighter. |
| 4.6-6.4 | Photon B (colour c3, label `10.2 eV`, the value = E2 - E1) flies from x = 400 until its tip meets the electron at (735, 540). |
| 5.6-6.2 | The ladder and the readout enter from the right (they are needed now). |
| 6.4 | Absorption: photon B is gone; a c3 ring expands from the electron (r 24 -> 120, fading, 0.4 s). |
| 6.4-6.7 | Electron jumps radially r1 -> r2 (`back` ease, one small overshoot). `lv` 0 -> 1. The ladder dot rises with it, the readout rolls -13.6 -> -3.4. The electron is live (focus) from 6.4 to 7.4. |
| 6.7-9.8 | Electron orbits slowly on the outer ring. Lamp slides out (7.0-7.6). |
| 9.8-10.1 | Electron drops r2 -> r1. `lv` 1 -> 0. Ladder dot falls, readout rolls back. |
| 9.9-11.7 | Photon C (c3, label `10.2 eV`) is born at the electron's position at 9.8 (313.9 deg, up-right), draws on and flies radially outward. It crosses only empty space; it fades before the frame edge. Its label rides on its lower-right side (the upper side is the frame), fading in once clear of the ladder's n=2 label. |
| 10.1-14 | Electron fast on the ground orbit again. Last 1.5 s: hold (the electron may keep orbiting). |

The photon is a travelling wave packet (part `photon`): the wave phase advances as it moves; a shorter
wavelength for the 10.2 eV photons than for the 6.0 eV one (wavelength inversely proportional to energy).
Keyframes use `S.key` (lv, electron radius, lamp x) and entrances `S.enter`.
