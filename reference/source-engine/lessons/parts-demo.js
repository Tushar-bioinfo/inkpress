// Proof lesson for "parts, not whole scenes": take ONE column of W and ONE pixel of x out as their own
// objects, multiply them alone, and keep the whole small on a top line as context.
// Same toy data as the dense-layer film; `pick` ops lift the parts, `mul` makes one piece of W x.
Ink.lesson({
  id: 'parts-demo',
  seed: 3,

  data: {
    x: [[0.9], [0.2], [0.6]],
    W: [[0.8, -1.0, 0.4], [-0.6, 1.2, -0.5]],
  },

  // Parts are data too: a column, a cell, and what they make together.
  ops: [
    { out: 'w2', fn: 'pick', of: 'W', col: 1 },
    { out: 'x2', fn: 'pick', of: 'x', cell: [1, 0] },
    { out: 'v', fn: 'mul', a: 'w2', b: 'x2' },
  ],

  objects: {
    W: { kind: 'tensor', of: 'W', sym: 'W', role: 'weights', c: 'c4', rowTex: '\\cd{n_#}', colTex: '\\ca{x_#}', block: 'dense' },
    x: { kind: 'tensor', of: 'x', sym: 'x', role: 'input', c: 'c1', rowTex: '\\ca{p_#}', block: 'input' },
    w2: { kind: 'tensor', of: 'w2', sym: '\\mathbf{w}_2', role: 'column 2', c: 'c4', rowTex: '\\cd{n_#}', cellTex: 'W_{#2}', block: 'dense' },
    x2: { kind: 'tensor', of: 'x2', sym: 'x_2', role: 'pixel 2', c: 'c1', block: 'input' },
    v: { kind: 'tensor', of: 'v', sym: '\\mathbf{v}', role: 'one piece', c: 'c3', blank: true, rowTex: '\\cd{n_#}', block: 'dense' },
  },

  beats: [
    { name: 'weights', title: 'One piece', shot: ['hero', 'W'],
      say: 'The weights W. Each column belongs to one input pixel.' },
    { name: 'one column', shot: ['focus', 'W', { col: 1 }],
      say: 'Look at one column alone: column 2 belongs to pixel 2.' },
    { name: 'lift out', shot: ['stage', [{ id: 'W', s: 0.6, a: 0.45 }, { id: 'x', s: 0.6, a: 0.45 }, '|', 'w2', 'x2']],
      do: [['calc', 'w2'], ['calc', 'x2']],
      say: 'Lift column 2 out of W, and pixel 2 out of x.' },
    { name: 'scale', title: 'Scale it', shot: ['stage', ['w2', '×', 'x2', '=', 'v']], do: [['calc', 'v']],
      say: 'Pixel 2 scales its column, one weight at a time.' },
    { name: 'in context', shot: ['stage', [{ id: 'W', s: 0.6, a: 0.5 }, { id: 'x', s: 0.6, a: 0.5 }, '|', 'w2', '×', 'x2', '=', { id: 'v', focus: true }]],
      q: 'What does column 1 add?',
      say: 'Every column makes a piece like this. Add the pieces: that is W x.' },
  ],
});
