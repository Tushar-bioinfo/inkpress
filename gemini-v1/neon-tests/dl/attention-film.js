// Scaled dot-product self-attention for 3 tokens (v8 shot-based film).
// Only toy inputs (q, K, V) are typed; scores, scaled scores, softmax weights, and blended output
// are derived via lmath ops. One live knob shifts q_2 so token 2 overtakes token 1.
Ink.lesson({
  id: 'attention-film',
  seed: 5,

  // 3 tokens, d_k = 2: one query vector q, 3 key rows in K, 3 value columns in V.
  data: {
    q: [[1.2], [0.4]],
    K: [
      [1.0, 0.2],
      [0.2, 1.4],
      [-0.8, 0.6],
    ],
    V: [
      [0.9, -0.4, 0.2],
      [0.1, 0.8, -0.6],
    ],
  },

  // Derived tensors: raw dot scores -> scale by sqrt(d_k) -> exp -> sum -> softmax weights -> value blend.
  ops: [
    { out: 'raw', fn: 'matvec', W: 'K', x: 'q' },
    { out: 'sc', fn: 'div', a: 'raw', b: Math.SQRT2 },
    { out: 'e', fn: 'map', of: 'sc', act: 'exp' },
    { out: 'tot', fn: 'sum', of: 'e' },
    { out: 'w', fn: 'div', a: 'e', b: 'tot' },
    { out: 'out', fn: 'matvec', W: 'V', x: 'w' },
  ],

  // Live knob: shifting q_2 swings attention from token 1 to token 2 and flips out_1's sign.
  knobs: [
    { id: 'q2', bind: 'q[1]', min: -0.5, max: 2.0, tex: 'q_2' },
  ],

  // Colour = identity: query c1, keys c4, values c2, attention weights & output c3, intermediates ink.
  objects: {
    arch: {
      kind: 'arch',
      blocks: [
        { id: 'score', label: 'score', icon: 'vector', of: 'q', inner: ['K', 'q'], out: 'raw' },
        { id: 'softmax', label: 'softmax', icon: 'curve', fn: 'exp', inner: 'e', in: 'sc', out: 'w' },
        { id: 'weights', label: 'weights', icon: 'bars', of: 'w', inner: 'wb', in: 'w', out: 'w' },
        { id: 'blend', label: 'blend', icon: 'sum', inner: ['V', 'w', 'out'], in: 'w', out: 'out' },
      ],
    },
    K: { kind: 'tensor', of: 'K', sym: 'K', role: 'keys', c: 'c4', rowTex: '\\cd{k_#}', colTex: '\\ca{d_#}', block: 'score' },
    q: { kind: 'tensor', of: 'q', sym: 'q', role: 'query', c: 'c1', rowTex: '\\ca{d_#}', block: 'score' },
    raw: { kind: 'tensor', of: 'raw', sym: 's', role: 'scores', c: 'ink', blank: true, rowTex: '\\mu{t_#}', block: 'score' },
    sc: { kind: 'tensor', of: 'sc', sym: '\\tilde{s}', role: 'scaled', c: 'ink', rowTex: '\\mu{t_#}', block: 'softmax' },
    e: { kind: 'tensor', of: 'e', sym: 'e', role: 'lifted', c: 'ink', rowTex: '\\mu{t_#}', block: 'softmax' },
    tot: { kind: 'tensor', of: 'tot', sym: 'Z', role: 'total', c: 'ink', block: 'softmax' },
    w: { kind: 'tensor', of: 'w', sym: 'w', role: 'weights', c: 'c3', blank: true, rowTex: '\\cc{t_#}', block: 'weights' },
    wb: { kind: 'bars', of: 'w', sym: 'w', role: 'weights', c: 'c3', rowTex: '\\cc{t_#}', block: 'weights' },
    V: { kind: 'tensor', of: 'V', sym: 'V', role: 'values', c: 'c2', rowTex: '\\cb{d_#}', colTex: '\\cc{v_#}', block: 'blend' },
    out: { kind: 'tensor', of: 'out', sym: 'y', role: 'blend', c: 'c3', blank: true, rowTex: '\\cc{d_#}', block: 'blend' },
  },

  beats: [
    {
      name: 'overview',
      title: 'Self-Attention',
      shot: 'wide',
      say: 'The query scores three keys, softmax makes weights, and values blend.',
    },
    {
      name: 'score keys',
      title: 'Score Keys',
      shot: ['stage', ['K', '×', 'q', '=', 'raw']],
      do: [['calc', 'raw']],
      say: 'Dot the query with each key row to score how well tokens match.',
    },
    {
      name: 'softmax weights',
      title: 'Softmax Weights',
      shot: ['stage', ['e', '/', 'tot', '=', 'w']],
      do: [['calc', 'w']],
      say: 'Scale by root d, exponentiate, then divide by the sum to get weights.',
    },
    {
      name: 'blend values',
      title: 'Blend Values',
      shot: ['stage', ['V', '×', 'w', '=', 'out']],
      think: { q: 'Which token value pulls the output most?', reveal: 'calc', at: 'w' },
      do: [['calc', 'out']],
      say: 'Each weight scales its value column; their sum is the output.',
    },
    {
      name: 'shift query',
      title: 'Shift Query',
      shot: ['stage', ['wb', '→', 'out']],
      qStyle: 'pause',
      think: { q: 'Query shifts up. Which token wins?', reveal: 'knob' },
      do: [['knob', 'q2', [[0, 0.4], [3.2, 1.8], [6.5, 1.8]]]],
      q: 'Which token wins when query shifts?',
      say: 'Raise the second query number so token two overtakes token one.',
    },
  ],
});
