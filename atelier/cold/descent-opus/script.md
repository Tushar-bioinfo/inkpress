# Walking downhill on error — script

Look riso, 20 shots, 51 beats, 178.5 s. Written by fable build.

| shot | beat | at s | say | show | focus | cam | on screen |
|---|---|---|---|---|---|---|---|
| 1 title | 1 | 0.0 | How does a model learn from its own mistakes? |  |  |  | HOW A MODEL · LEARNS |
| 2 knob (intro) | 1 | 3.4 | A model has a knob: one number, called w. | axes | axes | wide | 0 · 3 · 6 · 0 · 5 · 10 · w · error |
|  | 2 | 7.1 | Every setting leaves the model wrong by some amount. | bar | bar |  | — |
|  | 3 | 10.7 | Set to zero, it is wrong by nine. | bv:0 | bar:0, bv:0 |  | 9 |
|  | 4 | 13.5 | Set to three, it is not wrong at all. | bv:3 | bar:3, bv:3 |  | 0 |
| 3 bowl (intro) | 1 | 16.8 | Try every setting in between, and the tops make a bowl. | curve −bar, bv | curve | wide | — |
|  | 2 | 20.6 | The books call this error the loss. | term:loss | curve, term:loss |  | LOSS |
|  | 3 | 22.9 | And the knob itself is called a weight. | term:w | axes, term:w |  | 0 · 3 · 6 · 0 · 5 · 10 · w · error · WEIGHT |
|  | 4 | 25.4 | Learning means finding the bottom of the bowl. | bottom | curve, bottom |  | bottom |
| 4 blind (intro) | 1 | 29.5 | But the model cannot see the bowl. | ball −curve, term, bottom | ball |  | — |
|  | 2 | 31.9 | It only knows its own error, where it stands. |  | ball | on ball z 1.6 | — |
| 5 ask (intro) | 1 | 35.5 | So which way should it turn the knob, and how far? |  | ball | wide | — |
| 6 try1 (tries) | 1 | 42.5 | One idea is to try every setting. | g:1 | g:1 |  | 1 KNOB · 10 |
|  | 2 | 45.4 | Ten settings of one knob is ten tries. |  | g:1 |  | 1 KNOB · 10 |
| 7 try2 (tries) | 1 | 49.0 | Two knobs make ten times ten: a hundred tries. | g:2 | g:2 |  | 2 KNOBS · 100 |
|  | 2 | 52.7 | Three knobs make a thousand. | g:3 | g:3 |  | 3 KNOBS · 1000 |
|  | 3 | 55.0 | Real models have millions of knobs, so this never ends. |  | g:3 |  | 3 KNOBS · 1000 |
| 8 feel (walk) | 1 | 60.1 | Instead, the model feels the ground under its feet. | ball, tan | ball, tan | on ball+tan fit 0.55 | — |
|  | 2 | 63.5 | Here the ground tilts down toward the right. |  | tan |  | — |
|  | 3 | 66.4 | One step right, and the error falls by six. | tri | tri | on tri+tan fit 0.6 | 1 · 6 |
| 9 grad (walk) | 1 | 70.4 | The books call this tilt the gradient. | term:g, axes | tan, term:g | wide | GRADIENT |
|  | 2 | 72.9 | Here the tilt, the gradient, is minus six. | read −tri | read |  | w · 0 · ERROR · 9 · SLOPE · −6 |
| 10 step (walk) | 1 | 76.9 | Downhill is the other way from the slope, so go right. | arrow −term | arrow |  | — |
|  | 2 | 80.7 | Step a quarter of six: to one point five. |  | ball, read |  | w · 1.5 · ERROR · 2.25 · SLOPE · −3 |
|  | 3 | 83.9 | The error drops from nine to two point two five. |  | read |  | w · 1.5 · ERROR · 2.25 · SLOPE · −3 |
| 11 again (walk) | 1 | 88.5 | Feel again: the slope is now minus three. | tan −arrow | tan, read |  | w · 1.5 · ERROR · 2.25 · SLOPE · −3 |
|  | 2 | 91.7 | A quarter of that is a smaller step. |  | ball, read |  | w · 2.25 · ERROR · 0.56 · SLOPE · −1.5 |
|  | 3 | 94.4 | Then minus one point five, a smaller step still. |  | ball, read |  | w · 2.63 · ERROR · 0.14 · SLOPE · −0.75 |
| 12 flat (walk) | 1 | 98.6 | Near the bottom the ground goes flat, |  −read, axes | ball, tan | on ball+tan z 1.8 | — |
|  | 2 | 101.2 | So the steps shrink all by themselves. | trail | trail, ball | on trail+ball fit 0.6 | — |
|  | 3 | 104.3 | And here is the bowl it never saw. | curve, axes | curve, trail | wide | — |
| 13 rule | 1 | 107.9 | That is the whole rule: feel the slope, step the other way, repeat. |  |  |  | FEEL THE SLOPE · STEP DOWNHILL |
| 14 eq1 (formula) | 1 | 113.1 | Start from the weight you have now, w. | f:w | f:w |  | w · WEIGHT |
|  | 2 | 115.9 | Eta is the step size: the learning rate. | f:eta | f:eta |  | \eta · LEARNING RATE |
|  | 3 | 119.0 | And this is the gradient, the slope of the loss. | f:grad | f:grad |  | \dfrac{dL}{dw} · GRADIENT |
| 15 eq2 (formula) | 1 | 122.9 | Subtract it, because downhill is against the slope. | f:minus | f:minus |  | - |
|  | 2 | 126.3 | What comes out is the new weight. | f:new | f:new |  | w_{\text{new}} · = |
|  | 3 | 128.6 | With our numbers: one point five equals zero, | nums | nums |  | 1.5 = 0 - 0.25 \cdot (-6) |
|  | 4 | 131.9 | Minus zero point two five times minus six. |  | nums |  | 1.5 = 0 - 0.25 \cdot (-6) |
| 16 other (other) | 1 | 136.9 | Now start on the other side, at six. | axes, curve, ball | ball |  | — |
|  | 2 | 139.6 | The slope here is six, uphill to the right. | tan, read | tan, read |  | w · 6 · ERROR · 9 · SLOPE · 6 |
|  | 3 | 142.6 | The rule subtracts it, so the step goes left, | arrow −tan | arrow |  | — |
|  | 4 | 145.6 | Down to four point five. |  | ball, read |  | w · 4.5 · ERROR · 2.25 · SLOPE · 3 |
| 17 either (other) | 1 | 148.3 | From either side, the rule points downhill. |  | ball, curve |  | — |
| 18 big (break) | 1 | 152.4 | But what if the learning rate is too big? | curve, rate | rate |  | 0 · 3 · 6 · 0 · 5 · 10 · w · error · \eta = 1 |
|  | 2 | 155.0 | With a rate of one, the step is the whole slope. | ball | rate, ball |  | 0 · 3 · 6 · 0 · 5 · 10 · w · error · \eta = 1 |
|  | 3 | 158.3 | From zero it leaps six, right past the bottom. | hop:0 | hop:0 |  | 0 · 3 · 6 · 0 · 5 · 10 · w · error |
| 19 bounce (break) | 1 | 162.4 | There the slope is six, so it leaps back to zero. | hop:1 | hop:1 |  | 0 · 3 · 6 · 0 · 5 · 10 · w · error |
|  | 2 | 165.8 | It bounces forever and never settles. |  | hop |  | 0 · 3 · 6 · 0 · 5 · 10 · w · error |
|  | 3 | 169.3 | So the rate must be small enough to settle. |  | rate, hop |  | 0 · 3 · 6 · 0 · 5 · 10 · w · error · \eta = 1 |
| 20 end | 1 | 173.0 | Feel the slope, step against it, and repeat: that is gradient descent. |  |  |  | GRADIENT · DESCENT |
