// W3-C Stage 1: the exact atlas specs (out/asset-atlas/sections/06-forms-patterns.js L88-208, L898-1083),
// copied so the prototypes resolve the same figs (Ink.resolve) the atlas renders. Data only.
(function (global) {
  'use strict';
  const S = (global.W3C_SPECS = {});
  S.buildUp = {
    id: 'pat-build-up', pattern: 'build-up', form: 'plot', variant: 'scatter', seed: 5, motion: 'calm', title: 'Build-up Pattern',
    data: { points: [[1, 2.1], [1.5, 2.0], [2, 3.2], [2.5, 2.6], [3, 3.9], [3.5, 3.4], [4, 4.8], [4.5, 4.3], [5, 5.6], [5.5, 5.1], [6, 6.4], [6.5, 5.9]], xl: 'hours', yl: 'score' },
  };
  S.followOne = {
    id: 'pat-follow-one', pattern: 'follow-one', form: 'tree', variant: 'topdown', seed: 3, motion: 'calm', title: 'Follow-one Pattern',
    data: {
      root: { name: 'people', children: [
        { name: 'ill', p: 0.1, children: [{ name: 'hit', p: 0.9 }, { name: 'miss', p: 0.1 }] },
        { name: 'well', p: 0.9, children: [{ name: 'alarm', p: 0.2 }, { name: 'clear', p: 0.8 }] },
      ] },
      path: ['people', 'ill', 'hit'],
    },
  };
  S.compareTwo = {
    id: 'pat-compare-two', pattern: 'compare-two', form: 'dist', variant: 'curve', seed: 3, motion: 'calm', title: 'Compare-two Pattern',
    data: {}, params: { mean: 0, sd: 1, cut: 1 }, b: { params: { mean: 0, sd: 1.5, cut: 0.5 } },
  };
  S.oneDriver = {
    id: 'pat-one-driver', pattern: 'one-driver', form: 'plot', variant: 'projections', seed: 8, motion: 'calm', title: 'One-driver Pattern',
    data: { points: [[-2.1, -1.6], [-1.4, -1.5], [-1.1, -0.4], [-0.5, -0.8], [-0.2, 0.3], [0.3, 0.1], [0.6, 1.0], [1.1, 0.6], [1.5, 1.6], [2.0, 1.4]] },
    params: { angle: -25 }, driver: { param: 'angle', from: -25, to: 45 },
  };
  S.breakIt = {
    id: 'pat-break-it', pattern: 'break-it', form: 'scale', variant: 'line', seed: 3, motion: 'calm', title: 'Break-it Pattern',
    data: { min: 32, max: 43, marks: [{ name: 'cold', value: 34 }, { name: 'normal', value: 37 }, { name: 'flu', value: 39.5 }],
      thresholds: [{ name: 'fever', value: 38 }, { name: 'danger', value: 41 }], sym: 'T' },
    params: { value: 35 }, driver: { param: 'value', from: 35, to: 42.5 },
  };
  S.workedCalc = {
    id: 'pat-worked-calc', pattern: 'worked-calc', form: 'matrix', variant: 'multiply', seed: 3, motion: 'calm', title: 'Worked-calc Pattern',
    data: { a: [[1, 2, 0], [3, 1, 2]], b: [[2, 1], [0, 3], [1, 1]] },
  };
  S.tourOverview = {
    id: 'pat-tour-overview-fig', pattern: 'build-up', look: 'plate', pal: 'rose', seed: 3, motion: 'calm', form: 'blocks', title: 'Cell Seg Tour',
    data: { scene: 'cells', blocks: [{ kind: 'image', name: 'image' }, { kind: 'unet', name: 'U-Net' },
      [{ kind: 'map', name: 'seeds', peaks: true }, { kind: 'field', name: 'embed' }], { kind: 'mask', name: 'mask' }] },
  };
  S.tourStops = [{ at: 'image', partIndex: 0, partName: 'image' }, { at: 'U-Net', partIndex: 1, partName: 'U-Net' }];
})(typeof window !== 'undefined' ? window : globalThis);
