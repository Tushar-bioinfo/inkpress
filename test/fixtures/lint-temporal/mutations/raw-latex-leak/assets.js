globalThis.__INK_VIDEO_ASSETS = {
  anchors: {
    'trayProp:slot0': { x: 300, y: 280, w: 240, h: 200 },
    'eqHalf:half': { x: 1220, y: 280, w: 180, h: 180 },
    'cutawayWave:ramp': { x: 420, y: 280, w: 280, h: 220 },
  },
  parts: {
    trayProp: {
      kind: 'prop',
      box: { x: 260, y: 240, w: 620, h: 360 },
      customPicture: true,
      draw(S, pState, ctx) {
        S.poly([[260, 240], [880, 240], [880, 600], [260, 600]], { c: 'c1', fill: 'crayon', a: pState.effA });
        S.label(570, 420, 'Tray step', { size: 42, c: 'ink', a: pState.effA });
        if (ctx.clauseIdx >= 1 || ctx.beatP >= 0.4) {
          S.text(570, 500, 'Keep \\tfrac{1}{2} each step', { size: 38, c: 'c2', a: pState.effA });
        }
      },
    },
    eqHalf: {
      kind: 'equation',
      box: { x: 980, y: 260, w: 640, h: 240 },
      math: {
        x: 1300,
        y: 380,
        tex: '\\focus{a}{y} = \\focus{half}{\\dfrac{1}{2}} \\cdot x',
        size: 64,
        c: 'mathInk',
      },
    },
    cutawayWave: {
      kind: 'mechanism',
      box: { x: 340, y: 240, w: 680, h: 360 },
      customPicture: true,
      draw(S, pState, ctx) {
        S.path([[380, 520], [560, 380], [740, 310], [960, 280]], { c: 'c2', w: 5, a: pState.effA });
        S.label(680, 560, 'Wave ramp', { size: 42, c: 'ink', a: pState.effA });
      },
    },
  },
};
