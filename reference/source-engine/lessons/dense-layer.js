// Pilot lesson as a FILM: what one dense layer + ReLU does to a 3-pixel image.
// Format: lesson/README.md. Each beat names a SHOT; the runtime places everything, moves the camera,
// and adds the motion (soft glow focus, trails, landing tints). Only toy inputs are typed; every other number is computed.
// Route: wide -> into the input -> back out -> into the dense layer (W, b live there) -> work it -> back out ->
// into ReLU -> back out -> into the output. The viewer always knows which block the numbers are in.
Ink.lesson({
  id: 'dense-layer',
  seed: 7,

  // Toy inputs. x = ink in each of 3 pixels (0 = blank, 1 = full ink).
  data: {
    x: [[0.9], [0.2], [0.6]],
    W: [[0.8, -1.0, 0.4], [-0.6, 1.2, -0.5]],
    b: [[-0.1], [0.1]],
  },

  // Which objects play which role. The runtime derives z = W x + b and h = relu(z) from these.
  layer: { x: 'x', W: 'W', b: 'b', z: 'z', h: 'h', act: 'relu' },

  // Sliders in step mode (off stage, in the dock) and the drag shot in play mode.
  knobs: [
    { id: 'x1', bind: 'x[0]', min: 0, max: 1, tex: 'x_1' },
    { id: 'x2', bind: 'x[1]', min: 0, max: 1, tex: 'x_2' },
    { id: 'x3', bind: 'x[2]', min: 0, max: 1, tex: 'x_3' },
    { id: 'b1', bind: 'b[0]', min: -1, max: 1, tex: 'b_1' },
    { id: 'b2', bind: 'b[1]', min: -1, max: 1, tex: 'b_2' },
  ],

  // Colour = identity: x c1, W c4, b c2, h c3 (the answer), z ink. `block` = where the object lives (breadcrumb).
  // Each arch block names what is inside it (`inner`), what arrives (`in`) and what leaves (`out`).
  objects: {
    arch: {
      kind: 'arch',
      blocks: [
        { id: 'in', label: 'input', icon: 'image', inner: 'img', out: 'x' },
        { id: 'dense', label: 'dense', icon: 'net', inner: ['W', 'b'], in: 'x', out: 'z' },
        { id: 'relu', label: 'ReLU', icon: 'hinge', inner: 'relu', in: 'z', out: 'h' },
        { id: 'out', label: 'output', icon: 'vector', of: 'h', inner: 'plane', in: 'h' },
      ],
    },
    // a 12x12 picture drawn from code; the boxed strip (row 6, columns 5-7) holds x, so it follows the knobs
    img: { kind: 'pixels', of: 'x', n: 12, strip: [6, 5], role: 'image', block: 'input' },
    x: { kind: 'tensor', of: 'x', sym: 'x', role: 'input', c: 'c1', rowTex: '\\ca{p_#}', block: 'input' },
    W: { kind: 'tensor', of: 'W', sym: 'W', role: 'weights', c: 'c4', rowTex: '\\cd{n_#}', colTex: '\\ca{x_#}', block: 'dense' },
    b: { kind: 'tensor', of: 'b', sym: 'b', role: 'bias', c: 'c2', rowTex: '\\cd{n_#}', block: 'dense' },
    z: { kind: 'tensor', of: 'z', sym: 'z', role: 'sum', c: 'ink', blank: true, block: 'dense' },
    h: { kind: 'tensor', of: 'h', sym: 'h', role: 'output', c: 'c3', blank: true, block: 'output' },
    relu: { kind: 'plot', fn: 'relu', w: 480, h: 300, xr: [-1.2, 1.2], yr: [-0.3, 1.2], xl: 'z', tex: '\\cc{h}=\\max(0,\\,z)', block: 'ReLU' },
    plane: { kind: 'plane', w: 500, h: 500, xr: [-1.2, 1.2], yr: [-1.2, 1.2], xl: 'n_1', yl: 'n_2', block: 'output' },
  },

  beats: [
    { name: 'layer', title: 'One layer', shot: 'wide',
      say: 'A layer takes numbers in and hands new numbers on.' },
    { name: 'input', shot: ['dive', 'arch.in'],
      say: 'Inside the input: a small image. We follow three of its pixels.' },
    { name: 'x', shot: ['hero', 'x'], do: [['morph', 'img', 'x']],
      say: 'Three pixels stand up as a column of numbers: the input x.' },
    { name: 'to dense', shot: ['rise', 'arch.in'],
      say: 'Back out: x travels on into the dense layer.' },
    { name: 'dense', shot: ['dive', 'arch.dense'],
      say: 'Inside the layer: one weight per line of the net, one bias per neuron.' },
    { name: 'columns', shot: ['meet', 'W', 'x'],
      say: 'Each input scales its column of W; the sizes 3 and 3 match.' },
    { name: 'neuron 1', title: 'Neuron 1', shot: ['close', 'W', 0],
      say: 'Row 1 times x, pair by pair, then add up and add the bias.' },
    { name: 'neuron 2', shot: ['pull', 1],
      say: 'Same recipe with row 2. This sum comes out negative.' },
    { name: 'all at once', title: 'All at once', shot: ['wide', { fan: 6 }],
      say: 'Every neuron runs the same recipe at once: one matrix product.' },
    { name: 'to ReLU', shot: ['rise', 'arch.dense'],
      say: 'Back out: the sums z travel on into ReLU.' },
    { name: 'ReLU', shot: ['dive', 'arch.relu'], do: [['activate', 0]],
      say: 'ReLU keeps a positive sum and turns a negative one into zero.' },
    { name: 'gate 2', shot: ['hero', 'relu'], think: { q: 'Below zero. Output?', reveal: 'activate' }, do: [['activate', 1]],
      say: 'The second sum is below zero. Where does it land?' },
    { name: 'to output', shot: ['rise', 'arch.relu'],
      say: 'Back out: h leaves the layer as its output.' },
    { name: 'new place', shot: ['dive', 'arch.out'], do: [['morph', 'z', 'plane'], ['activate', 'plane']],
      say: 'Two outputs make a point. ReLU folds it out of the negative side.' },
    { name: 'drag', shot: ['hero', 'plane'], do: [['knob', 'x2', [[0, 0.2], [4, 1], [6, 1], [10, 0.2]]]],
      say: 'More ink in pixel 2 moves the point. Does it cross zero?' },
  ],
});
