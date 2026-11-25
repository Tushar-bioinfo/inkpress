// Beer-Lambert optical-density H&E stain deconvolution (Ruifrok & Johnston unmixing).
// Toy RGB optical densities `od = -log10(I / I0)` and pseudo-inverse stain matrix `U`
// project absorbance onto Haematoxylin (s_1) and Eosin (s_2), then clamp to physical >= 0.
Ink.lesson({
  id: 'he-unmix',
  seed: 5,

  // Toy inputs: pixel RGB optical density [OD_R, OD_G, OD_B]^T and 2x3 H&E unmixing matrix U.
  data: {
    od: [[0.52], [0.88], [0.24]],
    U: [
      [1.48, -0.16, 0.51],
      [-1.08, 1.12, -0.28],
    ],
  },

  // Stain deconvolution dataflow: linear projection U * od, then ReLU clamp for non-negativity.
  ops: [
    { out: 'raw', fn: 'matvec', W: 'U', x: 'od' },
    { out: 'c', fn: 'map', of: 'raw', act: 'relu' },
  ],

  // 1 live knob: sweep Red-channel optical density (strong Haematoxylin absorption).
  knobs: [
    { id: 'odR', bind: 'od[0]', min: 0.05, max: 0.95, tex: 'OD_R' },
  ],

  // Colour = identity: absorbance d (c1), unmixing matrix U (c4), projected z (ink), stains c (c3).
  objects: {
    arch: {
      kind: 'arch',
      blocks: [
        { id: 'od', label: 'OD', icon: 'vector', of: 'od', inner: 'od', out: 'od' },
        { id: 'unmix', label: 'unmix', icon: 'sum', inner: ['U', 'raw'], in: 'od', out: 'raw' },
        { id: 'clamp', label: 'clamp', icon: 'curve', fn: 'relu', inner: 'clampPlot', in: 'raw', out: 'c' },
        { id: 'stains', label: 'stains', icon: 'bars', of: 'c', inner: 'cb', in: 'c' },
      ],
    },
    od: { kind: 'tensor', of: 'od', sym: 'd', role: 'absorbance', c: 'c1', rowTex: '\\ca{ch_#}', block: 'OD' },
    U: { kind: 'tensor', of: 'U', sym: 'U', role: 'unmix', c: 'c4', rowTex: '\\cd{s_#}', colTex: '\\ca{ch_#}', block: 'unmix' },
    raw: { kind: 'tensor', of: 'raw', sym: 'z', role: 'projected', c: 'ink', blank: true, rowTex: '\\cd{s_#}', block: 'unmix' },
    clampPlot: { kind: 'plot', fn: 'relu', w: 460, h: 320, xr: [-0.4, 1.4], yr: [-0.2, 1.4], xl: 'z', tex: '\\cc{c}=\\max(0,\\,z)', block: 'clamp' },
    c: { kind: 'tensor', of: 'c', sym: 'c', role: 'stains', c: 'c3', blank: true, rowTex: '\\cc{s_#}', block: 'stains' },
    cb: { kind: 'bars', of: 'c', sym: 'c', role: 'stains', c: 'c3', rowTex: '\\cc{s_#}', block: 'stains' },
  },

  beats: [
    {
      name: 'overview',
      title: 'H&E Unmixing',
      shot: 'wide',
      say: 'Optical density tells how much purple and pink stain sits in one pixel.',
    },
    {
      name: 'basis match',
      shot: ['meet', 'U', 'od'],
      say: 'Each colour channel density weights one column of the unmixing matrix.',
    },
    {
      name: 'project',
      title: 'Project',
      shot: ['stage', ['U', '×', 'od', '=', 'raw']],
      do: [['calc', 'raw']],
      say: 'Multiply density by the unmixing matrix to get one score per stain.',
    },
    {
      name: 'clamp',
      title: 'Non-negative',
      shot: ['dive', 'arch.clamp'],
      do: [['calc', 'c']],
      say: 'Clamp negative scores to zero: a stain amount can never be negative.',
    },
    {
      name: 'what if',
      title: 'Red sweep',
      shot: ['hero', 'cb'],
      qStyle: 'pause',
      think: { q: 'Red absorbance rises. Which stain dominates?', reveal: 'knob' },
      do: [['knob', 'odR', [[0, 0.52], [3.5, 0.92], [6.5, 0.12], [9.5, 0.52]]]],
      q: 'When does Eosin drop to zero?',
      say: 'More red density boosts Haematoxylin and pushes Eosin down to zero.',
    },
  ],
});
