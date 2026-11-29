// Example lesson: cosine similarity between two 2D vectors.
Ink.lesson({
  id: 'cosine',
  seed: 7,

  data: {
    u: [[0.9], [0.3]],
    v: [[0.4], [0.8]],
  },

  knobs: [
    { id: 'u1', bind: 'u[0]', min: -1, max: 1, tex: 'u_1' },
    { id: 'u2', bind: 'u[1]', min: -1, max: 1, tex: 'u_2' },
    { id: 'v1', bind: 'v[0]', min: -1, max: 1, tex: 'v_1' },
    { id: 'v2', bind: 'v[1]', min: -1, max: 1, tex: 'v_2' },
  ],

  objects: {
    arch: {
      kind: 'arch',
      blocks: [
        { id: 'vec', label: 'vectors', icon: 'pixels', of: 'u', c: 'c1' },
        { id: 'angle', label: 'angle', icon: 'hinge', c: 'c3' },
      ],
    },
    u: { kind: 'tensor', of: 'u', sym: 'u', role: 'query', c: 'c1', rows: 'd_#', rowRole: 'dim' },
    v: { kind: 'tensor', of: 'v', sym: 'v', role: 'key', c: 'c4', rows: 'd_#', rowRole: 'dim' },
    plane: { kind: 'plane', w: 500, h: 500, xr: [-1.2, 1.2], yr: [-1.2, 1.2], xl: 'd_1', yl: 'd_2' },
    cosEq: { kind: 'eq', tex: '\\cos\\theta=\\frac{{u}\\cdot{v}}{\\|{u}\\|\\,\\|{v}\\|}', size: 72 },
  },

  beats: [
    {
      name: 'overview',
      q: 'How close are two vectors?',
      say: 'We compare direction by measuring the angle between two vectors.',
      layout: 'hero',
      show: ['arch'],
      do: [['enter', 'arch'], ['wait', 2]],
    },
    {
      name: 'inputs',
      q: 'What numbers enter?',
      say: 'Each vector holds two coordinates along our two axes.',
      layout: 'pair',
      show: ['u', 'v'],
      do: [['zoomIn', 'arch.vec', ['u', 'v']]],
    },
    {
      name: 'by hand',
      q: 'Where do they point?',
      say: 'Plot both vectors from the origin to see the angle.',
      layout: 'plot',
      show: ['u', 'v'],
      hero: 'plane',
      do: [['enter', 'plane'], ['morph', 'u', 'plane']],
    },
    {
      name: 'formula',
      q: 'How do we normalize alignment?',
      say: 'Divide the dot product by both lengths so scale drops out.',
      layout: 'row',
      show: ['u', '\\cdot', 'v'],
      below: ['cosEq'],
      do: [['enter', 'cosEq']],
    },
    {
      name: 'what if',
      q: 'What if u turns toward v?',
      say: 'Slide u_2 up to line the arrows up.',
      layout: 'plot',
      show: ['u', 'v'],
      hero: 'plane',
      do: [['knob', 'u2', [[0, 0.3], [3, 0.9], [6, 0.3]]]],
    },
  ],
});
