// Proof lesson for the general motion API: softmax built from small ops, no layer.
// Format: lesson/README.md. Only the three raw scores are typed; e, s and p are computed by `ops`.
// Route: wide -> into the scores (one is negative) -> exp lifts them (values ride the curve) -> sum them ->
// divide (a stage line e / s = p) -> out as bars -> a what-if knob -> push in on the smallest bar.
Ink.lesson({
  id: 'softmax',
  seed: 1,

  // Toy input: raw scores for three classes. One is negative, so it cannot be a share as it is.
  data: { z: [[2.0], [1.0], [-1.0]] },

  // Softmax as three small ops: lift with exp, add up, divide by the total.
  ops: [
    { out: 'e', fn: 'map', of: 'z', act: 'exp' },
    { out: 's', fn: 'sum', of: 'e' },
    { out: 'p', fn: 'div', a: 'e', b: 's' },
  ],

  knobs: [
    { id: 'z1', bind: 'z[0]', min: -1, max: 3.5, tex: 'z_1' },
    { id: 'z3', bind: 'z[2]', min: -2, max: 3, tex: 'z_3' },
  ],

  // Colour = identity: the scores are the input (c1), the shares are the answer (c3), e and the total are ink.
  objects: {
    arch: {
      kind: 'arch',
      blocks: [
        { id: 'scores', label: 'scores', icon: 'vector', of: 'z', inner: 'z', out: 'z' },
        { id: 'exp', label: 'exp', icon: 'curve', fn: 'exp', inner: 'curve', in: 'z', out: 'e' },
        { id: 'norm', label: 'divide', icon: 'sum', inner: ['e', 's'], out: 'p' },
        { id: 'out', label: 'shares', icon: 'bars', of: 'p', inner: 'pb', in: 'p' },
      ],
    },
    z: { kind: 'tensor', of: 'z', sym: 'z', role: 'scores', c: 'c1', rowTex: '\\ca{c_#}', block: 'scores' },
    curve: { kind: 'plot', fn: 'exp', w: 460, h: 340, xr: [-1.5, 2.3], yr: [0, 8], xl: 'z', tex: 'e^{\\,z}', block: 'exp' },
    e: { kind: 'tensor', of: 'e', sym: 'e', role: 'lifted', c: 'ink', blank: true, block: 'exp' },
    s: { kind: 'tensor', of: 's', sym: 's', role: 'total', c: 'ink', blank: true, block: 'divide' },
    p: { kind: 'tensor', of: 'p', sym: 'p', role: 'shares', c: 'c3', blank: true, rowTex: '\\cc{c_#}', block: 'divide' },
    pb: { kind: 'bars', of: 'p', sym: 'p', role: 'shares', c: 'c3', rowTex: '\\cc{c_#}', block: 'shares' },
  },

  beats: [
    { name: 'scores to shares', title: 'Softmax', shot: 'wide',
      say: 'Softmax turns raw scores into shares that add up to one.' },
    { name: 'scores', shot: ['dive', 'arch.scores'],
      say: 'Three raw scores, one per class. One of them is negative.' },
    { name: 'the problem', shot: ['focus', 'z', { row: 2 }],
      say: 'A share cannot be negative. This score needs fixing first.' },
    { name: 'to exp', shot: ['rise', 'arch.scores'],
      say: 'Back out: the scores travel on into the exp block.' },
    { name: 'lift', title: 'Lift', shot: ['dive', 'arch.exp'], do: [['calc', 'e']],
      say: 'Each score rides the curve: e to the z is always above zero.' },
    { name: 'to divide', shot: ['rise', 'arch.exp'],
      say: 'Back out: the lifted values travel on to be shared out.' },
    { name: 'total', title: 'Share out', shot: ['dive', 'arch.norm'], do: [['calc', 's']],
      say: 'First add the lifted values up into one total.' },
    { name: 'divide', shot: ['stage', ['e', '/', 's', '=', 'p']], do: [['calc', 'p']],
      say: 'Divide each by the total. Now the shares add up to one.' },
    { name: 'to shares', shot: ['rise', 'arch.norm'],
      say: 'Back out: the shares leave as the answer.' },
    { name: 'bars', shot: ['dive', 'arch.out'],
      say: 'One bar per class. Together the bars fill exactly one.' },
    { name: 'what if', title: 'What if', shot: ['hero', 'pb'], qStyle: 'pause',
      think: { q: 'Score 1 grows. What do the others do?', reveal: 'knob' },
      do: [['knob', 'z1', [[0, 2], [4, 3.4], [6, 3.4], [10, 2]]]],
      say: 'Push score 1 up. Its share grows, so the others must shrink.' },
    { name: 'small share', shot: ['focus', 'pb', { row: 2 }], q: 'Can a share ever reach zero?',
      say: 'The negative score still gets a small share, never zero.' },
  ],
});
