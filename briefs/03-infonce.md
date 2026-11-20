# Scene brief 03 — `infonce` (equation scene)

Idea in one line: each term of the loss is shown by what it does to one picture.
Driver: the temperature `tau`. Fixed scores `sp = 0.80`, `sn = -0.50`.
Computed every frame: `wp = exp(sp/tau)`, `wn = exp(sn/tau)`, `p = wp/(wp+wn)`, `L = -ln(p)`.
Layout `solo`. Duration 18 s. No title. Words on screen: 0.

Equation, centre (960, 290), size 112:
`\cc{L} = -\ln \frac{\exp(\ca{s^+}/\cd{\tau})}{\exp(\ca{s^+}/\cd{\tau}) + \exp(\cb{s^-}/\cd{\tau})}`
Colours stay with their symbol everywhere: s+ c1, s- c2, tau c4, L c3.

The picture, under the equation: one long share bar, x 480 to 1640, y 610 to 750. Left part solid c1,
width = p of the bar; right part c2 `hatch`. A felt outline around the whole bar, fill offset.
Percent numbers sit above each part (size 80, c1 and c2), from `p`. Math `\ca{s^+}=0.80` above the
left end and `\cb{s^-}=-0.50` above the right end (size 56).
Dial (part `dial`, c4) at (250, 680), size 280, with math `\cd{\tau}=<value, 2 decimals>` under it (size 68).
Loss readout: math `\cc{L}=` size 110 and `S.num(..., L, {dec: 2, size: 160, c: 'c3', hl: true})`,
centred as a pair on x = 960, y = 915.

Spotlight = wrap the lit term in `\lv{..}` and set `live:true` on the matching picture part.
While a spotlight is on, everything else dims (engine focus rule).

| time | what happens |
|---|---|
| 0.0-2.0 | The equation appears left to right (L, =, -ln, fraction bar, numerator, denominator terms). |
| 2.0-3.0 | The share bar draws on at tau = 1.00 (p is about 79 %). |
| 3.0-5.5 | Spotlight the numerator `\exp(s^+/\tau)`. The c1 part of the bar is live. |
| 5.5-8.0 | Spotlight `\exp(s^-/\tau)`. The c2 part of the bar is live. |
| 8.0-8.6 | The dial enters. Spotlight moves to every `\tau`. |
| 9.0-12.5 | The dial turns: tau 1.00 -> 0.20 (io). The c1 part grows to nearly the whole bar; percents roll. |
| 13.0-13.6 | Spotlight `-\ln`. The loss readout enters (L is about 0.00). |
| 13.8-15.8 | The dial turns back: tau 0.20 -> 1.00. The c1 part shrinks; L climbs to about 0.24. |
| 16-18 | Everything lit, hold. |

Check: at tau = 0.50 the bar shows 93 % and L = 0.07.
