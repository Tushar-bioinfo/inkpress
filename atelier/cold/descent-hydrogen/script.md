# Walking downhill — script

Look riso, 19 shots, 40 beats, 168.5 s. Written by fable build.

| shot | beat | at s | say | show | focus | cam | on screen |
|---|---|---|---|---|---|---|---|
| 1 title | 1 | 0.0 | How does a model learn to fix its own bad guess? |  |  |  | WALKING · DOWNHILL |
| 2 setup (line) | 1 | 3.8 | A tiny model turns each input into a guess using one knob. | axes, model | model | wide | — |
|  | 2 | 8.4 | The books call that knob a weight. | knob, termW | knob, termW |  | KNOB · 1 · WEIGHT |
|  | 3 | 10.6 | With weight one, both guesses land below the targets. | gaps −termW, knob | gaps | [660, 520] z 1.32 | 2 · 4 |
| 3 score (line) | 1 | 14.7 | Square each gap and add them, and the error is twenty. | knob, err | gaps, err | wide | 2 · 4 · SQUARED ERROR · 20 |
|  | 2 | 18.3 | The books call that squared error the loss. | termL −knob | err, termL |  | SQUARED ERROR · 20 · LOSS |
| 4 wrong (line) | 1 | 22.0 | Suppose we jump blind and push the weight to five. | knob −termL | model, knob | wide | KNOB · 5 |
|  | 2 | 25.6 | Now the line shoots past, and the loss is still twenty. |  | gaps, err |  | 2 · 4 · SQUARED ERROR · 20 |
|  | 3 | 29.9 | Blind jumps fail, so we need a map of the hill. |  | model, err |  | SQUARED ERROR · 20 |
| 5 curve (bowl) | 1 | 33.8 | Plot the loss for every weight, and the points form a bowl. | axes, dots, curve | dots, curve | wide | L = 0 |
|  | 2 | 37.6 | At weight three the bowl hits bottom, where loss is zero. |  | dots:3 | on dots:3 z 1.4 | L = 0 |
| 6 ride (bowl) | 1 | 42.0 | Drop our starting weight of one onto the left wall. | ball −dots | ball | wide | — |
|  | 2 | 45.4 | Right here the floor tilts sharply downward to the right. | slope | ball, slope | on ball+slope z 1.35 | SLOPE  −20 |
| 7 gradient (bowl) | 1 | 49.3 | At weight one, that slope is minus twenty. |  | slope |  | SLOPE  −20 |
|  | 2 | 52.7 | The books call that slope the gradient. | termG | slope, termG | wide | SLOPE  −20 · GRADIENT |
| 8 stepSize (steps) | 1 | 55.7 | To walk downhill, we step opposite the sign of the slope. | axes, walker | walker | wide | g = −20 |
|  | 2 | 59.6 | Multiply the slope by a small scale factor, zero point zero five. | stepBox | walker, stepBox |  | g = −20 · RATE  0.05 · STEP · +1 |
|  | 3 | 64.7 | The books call that scale factor the learning rate. | termA | stepBox, termA |  | RATE  0.05 · STEP · +1 · LEARNING RATE |
| 9 stepOne (steps) | 1 | 68.2 | Subtracting zero point zero five times minus twenty adds one. | trail:0 −termA | stepBox |  | RATE  0.05 · STEP · +1 |
|  | 2 | 73.1 | So weight one steps to two, and loss drops to five. | trail:1 −stepBox | walker, trail:1 | on walker z 1.35 | 2 · g = −10 |
| 10 stepTwo (steps) | 1 | 77.9 | Now the bowl is flatter, so the gradient shrinks to minus ten. | stepBox | walker | wide | g = −10 |
|  | 2 | 82.1 | The same rate takes half a step, to two point five. | trail:2 | walker, trail:2 |  | 2.5 · g = −5 |
|  | 3 | 86.2 | Closer to the bottom, the steps slow down on their own. | trail:3 | walker, trail |  | 1 · 2 · 2.5 · 2.75 · g = −2.5 |
| 11 rule (rule) | 1 | 90.9 | Step opposite the slope, scaled by the learning rate, and repeat. | sym | sym | wide | w' · = · w · - · \alpha · g |
| 12 twins1 (rule) | 1 | 95.7 | The letter w is the current weight, our knob right now. | twin:w | sym:w, twin:w |  | w · WEIGHT |
|  | 2 | 99.6 | The letter g is the gradient, how steeply the bowl tilts. | twin:g | sym:g, twin:g |  | g · GRADIENT |
| 13 twins2 (rule) | 1 | 104.2 | Alpha is the learning rate, the step size we pick. | twin:alpha | sym:alpha, twin:alpha |  | \alpha · 0.05 · LEARNING RATE |
|  | 2 | 107.7 | Subtracting alpha times g gives w prime, the new weight. | twin:new | sym:new, twin:new |  | w' · NEW WEIGHT |
|  | 3 | 112.8 | The gradient says which way; the learning rate sets how far. |  | twin:g, twin:alpha |  | GRADIENT · 0.05 · LEARNING RATE |
| 14 rightWall (other) | 1 | 117.9 | Test the rule on the right wall, at weight five. | axes, ballR | ballR | on ballR z 1.35 | w = 5 |
|  | 2 | 121.2 | Here the floor tilts up, so the gradient is plus twenty. | calcR | ballR, calcR | wide | w = 5 · g = +20 · STEP · −1.0 |
| 15 stepLeft (other) | 1 | 125.5 | Subtracting zero point zero five times plus twenty subtracts one. |  | calcR | wide | g = +20 · STEP · −1.0 |
|  | 2 | 130.7 | Subtracting a positive gradient walks left, to weight four. | markR | ballR, markR |  | w = 4 |
| 16 tooBig (brk) | 1 | 136.1 | Now push the learning rate up to zero point two five. | axes, rateB | rateB | wide | LEARNING RATE · 0.25 · STEP  +5 |
|  | 2 | 140.0 | Back at weight one, that big rate turns the slope into plus five. | dotB | dotB, rateB |  | LEARNING RATE · 0.25 · STEP  +5 |
| 17 overshoot (brk) | 1 | 144.9 | So the weight leaps past the bottom and lands at six. | arc1 | dotB, arc1 |  | — |
|  | 2 | 148.6 | The loss climbs from twenty to forty-five, worse than before. | warnB −rateB | dotB, warnB | [780, 520] z 1.32 | OVERSHOOT · 45 |
| 18 recap (recap) | 1 | 153.9 | With a calm learning rate, each step reads the slope and walks downhill. | axes, bowlR, pathR | bowlR, pathR | wide | — |
|  | 2 | 158.9 | Follow the gradient in small steps, and the model finds the bottom. | minR | pathR, minR | [960, 520] z 1.32 | MINIMUM |
| 19 end | 1 | 164.6 | That steady downhill walk is gradient descent. |  |  |  | GRADIENT · DESCENT |
