# Scene brief 01 — `cosine` (circle with vectors)

Idea in one line: cosine similarity is the shadow one arrow casts on another.
Driver: the angle `th` of arrow z. Everything else is computed from it: `cos = Math.cos(th)`.
Layout `hero+read`. Duration 12 s. No title. Words on screen: at most 2 ("no shadow").

Geometry: unit circle centre (720, 560), radius R = 350. Anchor arrow `a` fixed along +x.
Arrow `z` at angle `th` (degrees, counter-clockwise). Both arrows end on the circle.

Subjects: each arrow tip has a medallion (size 170) centred outside the circle at radius R + 115
along its arrow, with a sticker inside. Anchor: sticker `fox_anchor`, colour c4. z: sticker
`fox_positive`, colour = sign colour. Near straight up (about 64-116 deg) the frame is too close
for 170 px, so the z medallion shrinks just enough to stay 60 px inside the top edge, keeping its
30 px gap to the circle.

| time | what happens |
|---|---|
| 0.0-1.2 | Circle draws on (ink, mark width, no fill). A faint mute cross through the centre (guide, dashed). |
| 1.0-1.8 | Anchor arrow draws from centre to (cx+R, cy), colour c4, hero width. Anchor medallion pops in. Math label `\cd{a}` size 80. |
| 1.8-2.8 | Arrow z draws at th = 150 deg, hero width, colour by sign. z medallion pops in, math label `z`. |
| 2.6-3.4 | Drop line, shadow bar and wedge (radius 130, tone2) appear; the readout appears. |
| 3.4-5.6 | th sweeps 150 -> 90 (io). Shadow shrinks to nothing. |
| 5.6-6.6 | Hold at 90. A hand note "no shadow" (2 words) pops near the centre, then leaves. |
| 6.6-9.4 | th sweeps 90 -> 25 (io). Shadow grows to the right. |
| 9.4-12 | Hold at 25. The readout is live (focus). A tiny settle: th dips to 23 and returns to 25. |

Labels: math `a` and `z` (size 80) sit beside the middle of their arrows, offset 48 px along the
normal on the side away from the wedge (a: below its arrow; z: the +90 deg side). Never on a line.
No degree label.

Shadow bar = a cast shadow on a floor: height 34, solid fill in the sign colour, ink outline,
offset fill, from x = cx to x = cx + R*cos. Its top edge sits 84 px below the horizontal axis
(the review asked for 58; at 58 the bar runs through label `a`, which sits 48 px below its arrow).
The dashed drop line runs from z's tip straight down to the bar's far end.

Colour by sign of cos: z arrow, its medallion, the shadow bar, the wedge and the readout number are
c2 while cos < 0 and c1 while cos >= 0. The switch happens exactly at 90 deg (no blend).

Readout, right side: `S.math(1570, 400, '\\cos\\theta', {size: 84})` and under it
`S.num(1570, 600, cos, {dec: 2, sign: true, size: 170, c: <sign colour>, hl: true})`.
It appears at 2.6 s with the shadow. Nothing touches the anchor medallion.

Must be true in every frame after 3.4 s: the shadow bar's length equals R * |cos| and the number shown
equals the bar. If th is scrubbed by hand the picture stays consistent.
