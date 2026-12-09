// PARKED looks and palettes. Not loaded by any page or tool.
// The locked set (engine/looks.js) is looks plate + poster with palettes rose + night.
// This file holds the rest, unchanged: looks medallion, sheet, board and palettes press, mint,
// pitch, plum. To bring them back, add after engine/looks.js:
//   <script src="engine/parked.js"></script>
(function (global) {
  'use strict';

  const Ink = global.Ink;
  if (!Ink || !Ink._lookKit) throw new Error('Load engine/looks.js before engine/parked.js');
  const { hexToRgba, paintPaperAndGrain, isQuietBg, paintHalftoneGrid, paintRadialBloom, defaultTitle } = Ink._lookKit;

  const PALETTES = {
    press: {
      id: 'press',
      kind: 'light',
      dark: false,
      paper: '#F2E8D5',
      paper2: '#E9DCC3',
      ink: '#1F1B2D',
      mute: '#6F6878',
      c1: '#0FA08B',
      c2: '#E5483B',
      c3: '#F0A81C',
      c4: '#6B4FD8',
    },
    mint: {
      id: 'mint',
      kind: 'light, 2-ink',
      dark: false,
      paper: '#EEE9D9',
      paper2: '#E2DBC6',
      ink: '#12313A',
      mute: '#5E7A80',
      c1: '#0E9C8C',
      c2: '#F2683A',
      c3: '#D94C1E',
      c4: '#0B6F78',
    },
    pitch: {
      id: 'pitch',
      kind: 'dark',
      dark: true,
      paper: '#0B0C0E',
      paper2: '#17181A',
      ink: '#F2F2F0',
      mute: '#A29F97',
      c1: '#5FDCC4',
      c2: '#FF6F86',
      c3: '#FF5A36',
      c4: '#7FB0FF',
    },
    plum: {
      id: 'plum',
      kind: 'dark, 2-ink',
      dark: true,
      paper: '#1B1024',
      paper2: '#281736',
      ink: '#F7E8DC',
      mute: '#A890B4',
      c1: '#FF5C9A',
      c2: '#A58BFF',
      c3: '#FFC2D8',
      c4: '#C9BBFF',
    },
  };

  const LOOKS = {
    medallion: {
      id: 'medallion',
      defaultPalettes: ['press', 'night'],
      fonts: {
        display: "'Fraunces', Georgia, serif",
        label: "'Shantell Sans', cursive, sans-serif",
        num: "'Fraunces', Georgia, serif",
        hand: "'Shantell Sans', cursive, sans-serif",
        mono: "'Space Mono', monospace",
        displayWeight: 800,
        labelWeight: 600,
        numWeight: 800,
        displayTracking: '-0.01em',
        numTracking: '-0.02em',
      },
      caps: false,
      capsLabel: false,
      capsDisplay: false,
      safeMargin: 70,
      screen: { pitch: 14, angle: 28 },
      bg(ctx, pal, rnd, opts) {
        paintPaperAndGrain(ctx, pal, rnd);
        if (isQuietBg(opts)) return;
        const hues = ['c1', 'c3', 'c2', 'c4'];
        const i0 = Math.floor(rnd('h0') * hues.length);
        const hA = pal[hues[i0 % hues.length]];
        const hB = pal[hues[(i0 + 1) % hues.length]];
        const hC = pal[hues[(i0 + 2) % hues.length]];
        // Clearly visible blooms at edges/corners, centre stays clean (coverage < 18 %).
        const alpha = pal.dark ? 0.55 : 0.62;
        const corners = [[0, 0], [1920, 0], [1920, 1080], [0, 1080]];
        const c0 = Math.floor(rnd('mc0') * 4);
        const pick = [c0, (c0 + 2) % 4, (c0 + (rnd('mc2') > 0.5 ? 1 : 3)) % 4];
        const spots = pick.map((ci, i) => {
          const [kx, ky] = corners[ci];
          const sx = kx === 0 ? 1 : -1;
          const sy = ky === 0 ? 1 : -1;
          return [
            kx + sx * (60 + rnd('mx' + i) * 170),
            ky + sy * (50 + rnd('my' + i) * 130),
            [400, 440, 320][i] + rnd('mr' + i) * 80,
            [hA, hB, hC][i],
            15 + Math.round(rnd('ma' + i) * 30),
          ];
        });
        const count = rnd('n') > 0.45 ? 3 : 2;
        for (let i = 0; i < count; i++) {
          const [cx, cy, R, col, ang] = spots[i];
          paintRadialBloom(ctx, cx, cy, R, col, 14, ang, 5.6, alpha);
        }
      },
      ornament() {},
      title: defaultTitle,
      num: null,
      tag: null,
    },

    sheet: {
      id: 'sheet',
      defaultPalettes: ['press', 'pitch'],
      fonts: {
        display: "'Bricolage Grotesque', system-ui, sans-serif",
        label: "'Space Mono', monospace",
        num: "'Bricolage Grotesque', system-ui, sans-serif",
        hand: "'Shantell Sans', cursive, sans-serif",
        mono: "'Space Mono', monospace",
        displayWeight: 800,
        labelWeight: 700,
        numWeight: 800,
        labelTracking: '0.06em',
        numTracking: '-0.02em',
      },
      caps: true,
      capsLabel: true,
      capsDisplay: false,
      safeMargin: 70,
      screen: { pitch: 14, angle: 35 },
      bg(ctx, pal, rnd, opts) {
        paintPaperAndGrain(ctx, pal, rnd);
        if (isQuietBg(opts)) return;
        const corner = Math.floor(rnd('sheetCorner') * 4);
        const cx = (corner === 1 || corner === 2 ? 1820 : 100) + (rnd('sheetJx') - 0.5) * 140;
        const cy = (corner >= 2 ? 1020 : 60) + (rnd('sheetJy') - 0.5) * 100;
        const bloomCol = [pal.c1, pal.c4, pal.c2][Math.floor(rnd('sheetHue') * 3)];
        paintRadialBloom(ctx, cx, cy, 400 + rnd('sheetR') * 120, bloomCol, 14, 35, 3.8, pal.dark ? 0.22 : 0.26);

        // Faint dotted edge band along the outer 24px rim.
        const bandAlpha = pal.dark ? 0.22 : 0.28;
        paintHalftoneGrid(ctx, {
          x0: 0, y0: 0, x1: 1920, y1: 1080,
          pitch: 14, angleDeg: 0, color: pal.mute, alpha: bandAlpha,
          dotRadiusFn(px, py) {
            const edgeDist = Math.min(px, 1920 - px, py, 1080 - py);
            if (edgeDist > 22) return 0;
            return 1.2 * (1 - edgeDist / 26);
          },
        });
      },
      ornament(S) {
        // Crop marks at all 4 corners
        const m = 34;
        const len = 26;
        const g = { c: 'mute', w: 2.5, a: 0.75, wobble: 0.35 };
        // Top-left (offset slightly around reg target)
        S.line(m + 24, m, m + 24 + len, m, g);
        S.line(m, m + 24, m, m + 24 + len, g);
        // Top-right
        S.line(1920 - m - len, m, 1920 - m, m, g);
        S.line(1920 - m, m, 1920 - m, m + len, g);
        // Bottom-left
        S.line(m, 1080 - m, m + len, 1080 - m, g);
        S.line(m, 1080 - m - len, m, 1080 - m, g);
        // Bottom-right
        S.line(1920 - m - len, 1080 - m, 1920 - m, 1080 - m, g);
        S.line(1920 - m, 1080 - m - len, 1920 - m, 1080 - m, g);

        // Registration target top-left
        const rx = 44, ry = 44;
        S.circle(rx, ry, 11, { c: 'mute', w: 2.2, a: 0.85, overshoot: 0, wobble: 0.3 });
        S.line(rx - 19, ry, rx + 19, ry, { c: 'mute', w: 2, a: 0.85, wobble: 0.25 });
        S.line(rx, ry - 19, rx, ry + 19, { c: 'mute', w: 2, a: 0.85, wobble: 0.25 });

        // 4 ink dots top-right (c1..c4)
        const inks = ['c1', 'c2', 'c3', 'c4'];
        for (let i = 0; i < inks.length; i++) {
          S.circle(1752 + i * 32, 44, 9.5, {
            c: 'ink',
            fc: inks[i],
            fill: 'solid',
            w: 2.6,
            off: false,
            overshoot: 0,
            wobble: 0.35,
          });
        }
      },
      title(S, text, opts) {
        const o = opts || {};
        const x = o.x != null ? o.x : 110;
        const y = o.y != null ? o.y : 120;
        const size = Math.max(56, o.size || 74);
        const anchor = o.anchor || 'start';
        const str = String(text);
        // Hero word: patch + tint copy + front, like the hero number (no underline: the
        // patch already sits under the baseline).
        S.label(x, y, str, { size, c: o.c || 'ink', anchor, font: 'display', a: o.a != null ? o.a : 1, hero: true, _kind: 'title' });
      },
      num: null,
      tag: null,
    },

    board: {
      id: 'board',
      defaultPalettes: ['pitch', 'night'],
      fonts: {
        display: "'Inter Tight', system-ui, sans-serif",
        label: "'Inter Tight', system-ui, sans-serif",
        num: "'JetBrains Mono', monospace",
        hand: "'Shantell Sans', cursive, sans-serif",
        mono: "'JetBrains Mono', monospace",
        displayWeight: 800,
        labelWeight: 600,
        numWeight: 600,
        displayTracking: '-0.02em',
        numTracking: '-0.055em',
      },
      caps: false,
      capsLabel: false,
      capsDisplay: false,
      safeMargin: 70,
      screen: { pitch: 14, angle: 42 },
      bg(ctx, pal, rnd, opts) {
        paintPaperAndGrain(ctx, pal, rnd);
        if (isQuietBg(opts)) return;
        const flip = rnd('boardFlip') > 0.5;
        const j = (k, s) => (rnd(k) - 0.5) * s;
        const a = flip ? [140 + j('bax', 160), 120 + j('bay', 120)] : [1780 + j('bax', 160), 120 + j('bay', 120)];
        const b = flip ? [1780 + j('bbx', 160), 960 + j('bby', 120)] : [140 + j('bbx', 160), 960 + j('bby', 120)];
        const pairs = [['c4', 'c2'], ['c1', 'c4'], ['c2', 'c1']];
        const [ha, hb] = pairs[Math.floor(rnd('boardHue') * pairs.length)];
        const alpha = pal.dark ? 0.16 : 0.18;
        paintRadialBloom(ctx, a[0], a[1], 350 + rnd('bar') * 90, pal[ha], 14, 42, 3.4, alpha);
        paintRadialBloom(ctx, b[0], b[1], 350 + rnd('bbr') * 90, pal[hb], 14, 42, 3.4, alpha);
      },
      ornament() {},
      title: defaultTitle,
      num: null,
      tag: null,
    },
  };

  Object.keys(PALETTES).forEach(function (id) { Ink.palette(PALETTES[id]); });
  Object.keys(LOOKS).forEach(function (id) { Ink.look(LOOKS[id]); });
})(typeof window !== 'undefined' ? window : globalThis);
