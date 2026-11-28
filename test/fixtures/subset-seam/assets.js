(function (global) {
  'use strict';

  function createAssets() {
    var mkBox = function (x, y, w, h) { return { x: x, y: y, w: w, h: h }; };
    var mkBlock = function (x, y, w, h, label, colorTok, seed) {
      return {
        kind: 'figure',
        box: mkBox(x, y, w, h),
        draw: function (S, pState) {
          S.crayon(
            [[x, y], [x + w, y], [x + w, y + h], [x, y + h]],
            { c: colorTok, seed: seed, a: pState.effA }
          );
          S.rect(x, y, w, h, { c: 'ink', w: 4, a: pState.effA });
          S.label(x + w * 0.5, y + h * 0.5, label, {
            size: 38, c: 'mathInk', font: 'labelVideo', preserveCase: true, qual: true, a: pState.effA,
          });
        },
      };
    };

    return {
      order: [
        'bgStatic',
        'retireBeforePart',
        'carryPart',
        'crossCutRetirePart',
        'dockCarryPart',
        's02OnlyPart',
        's03LatePart',
      ],
      anchors: {
        bgStatic: mkBox(80, 80, 280, 100),
        retireBeforePart: mkBox(80, 220, 460, 240),
        carryPart: mkBox(600, 220, 560, 300),
        crossCutRetirePart: mkBox(1220, 220, 560, 300),
        dockCarryPart: mkBox(80, 560, 420, 260),
        s02OnlyPart: mkBox(600, 580, 560, 340),
        s03LatePart: mkBox(1220, 580, 560, 340),
      },
      parts: {
        bgStatic: mkBlock(80, 80, 280, 100, 'Static BG', 'mute', 11),
        retireBeforePart: mkBlock(80, 220, 460, 240, 'Retire S01', 'c2', 12),
        carryPart: mkBlock(600, 220, 560, 300, 'Carry S01->S02', 'c1', 13),
        crossCutRetirePart: mkBlock(1220, 220, 560, 300, 'Cross Cut Retire', 'c3', 14),
        dockCarryPart: mkBlock(80, 560, 420, 260, 'Dock Carry', 'c1', 15),
        s02OnlyPart: mkBlock(600, 580, 560, 340, 'S02 Only', 'c2', 16),
        s03LatePart: mkBlock(1220, 580, 560, 340, 'S03 Late', 'c3', 17),
      },
    };
  }

  global.__INK_VIDEO_ASSETS = createAssets;
})(typeof window !== 'undefined' ? window : globalThis);
