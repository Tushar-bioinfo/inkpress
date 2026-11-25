// Custom Inkpress slot: 2D 3x3 convolution kernel sliding over a 5x5 input grid.
// Pattern: one-driver (pos in 0..8 -> row, col in 0..2), computed inner product readout.
// V3 craft: flat fills only (zero halftone behind digits), signed Ink.micro.cell kernel, 5-step flat
// feature map on a paper knockout, and one gutter-routed link (never crosses a cell or a label).
Ink.slot('conv-kernel', {
  params: {
    pos: { min: 0, max: 8, default: 0, dec: 0 },
  },
  schema: {
    type: 'object',
    req: {
      grid: {
        type: 'array',
        min: 5,
        max: 5,
        of: { type: 'array', min: 5, max: 5, of: { type: 'number', min: -10, max: 10 } },
      },
      kernel: {
        type: 'array',
        min: 3,
        max: 3,
        of: { type: 'array', min: 3, max: 3, of: { type: 'number', min: -10, max: 10 } },
      },
    },
  },
  compute(data, params) {
    const pos = Math.max(0, Math.min(8, Math.round(params.pos)));
    const row = Math.floor(pos / 3);
    const col = pos % 3;
    const G = data.grid;
    const K = data.kernel;

    const outMap = [];
    let maxAbsOut = 1e-6;
    for (let r = 0; r < 3; r++) {
      const rr = [];
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let kr = 0; kr < 3; kr++) {
          for (let kc = 0; kc < 3; kc++) {
            sum += G[r + kr][c + kc] * K[kr][kc];
          }
        }
        rr.push(sum);
        if (Math.abs(sum) > maxAbsOut) maxAbsOut = Math.abs(sum);
      }
      outMap.push(rr);
    }

    let maxAbsIn = 1e-6;
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        if (Math.abs(G[r][c]) > maxAbsIn) maxAbsIn = Math.abs(G[r][c]);
      }
    }

    const dot = outMap[row][col];
    return {
      nums: {
        dot: { value: dot, dec: 0, unit: '', shown: true },
        stepIdx: { value: pos + 1, dec: 0, unit: '', shown: true },
      },
      readout: 'dot',
      readoutLabel: 'y',
      steps: [],
      broken: false,
      items: ['input', 'kernel', 'output'],
      geom: { pos, row, col, outMap, maxAbsOut, maxAbsIn },
    };
  },
  draw(S, box, fig, state) {
    const rev = state.reveal != null ? state.reveal : 1;
    if (rev <= 0.01) return;

    const G = state.data.grid;
    const K = state.data.kernel;
    const g = state.computed.geom;
    const main = state.role === 'b' ? 'c2' : 'c1';
    const opp = state.role === 'b' ? 'c1' : 'c2';
    const dark = Boolean(S.pal && S.pal.dark);
    const base = dark ? 'paper2' : 'paper';
    const M = Ink.micro || null;
    const hasCell = Boolean(M && typeof M.cell === 'function');
    const fs = Math.max(34, fig.ctx.minFont, Math.min(44, Math.round(Math.min(box.w, box.h) * 0.068)));
    const MINUS = '−';
    const MAP_STEPS = [0, 0.16, 0.34, 0.56, 0.80];

    const padX = 14;
    const padTop = fs + 18;
    const padBot = 14;
    const uw = box.w - 2 * padX;
    const uh = box.h - padTop - padBot;

    // Top row: 5x5 INPUT (left) -> gutter link -> 3x3 MAP (right), sharing one vertical band.
    // Bottom row (strictly below the top band): step counter (left) + 3x3 KERNEL (right).
    const colGap = Math.max(56, Math.round(uw * 0.11));
    const maxLeftW = Math.floor((uw - colGap) * 0.57);
    const maxRightW = uw - colGap - maxLeftW;

    const topMaxH = Math.floor(uh * 0.58);
    const inCell = Math.max(28, Math.floor(Math.min(maxLeftW / 5, topMaxH / 5)));
    const inSize = inCell * 5;

    const outCell = Math.max(32, Math.floor(Math.min(maxRightW / 3, inSize / 3)));
    const outSize = outCell * 3;

    const totalTopW = inSize + colGap + outSize;
    const xLeft = box.x + (box.w - totalTopW) / 2;
    const xRight = xLeft + inSize + colGap;

    const botGap = 24;
    const kCell = Math.max(24, Math.floor(Math.min(maxRightW / 3, (uh - inSize - botGap - fs - 16) / 3)));
    const kSize = kCell * 3;
    const contentH = inSize + botGap + fs + 12 + kSize;
    const inY = box.y + padTop + Math.max(0, (uh - contentH) * 0.45);
    const outY = inY + (inSize - outSize) / 2;

    const isInt = (v) => Math.abs(v - Math.round(v)) < 1e-6;
    const signed = (v) => (isInt(v) ? (v > 0 ? `+${v}` : v < 0 ? `${MINUS}${Math.abs(v)}` : '0') : (v > 0 ? '+' : v < 0 ? MINUS : '') + Math.abs(v).toFixed(1));
    const plain = (v) => (v < 0 ? MINUS : '') + (isInt(v) ? String(Math.abs(v)) : Math.abs(v).toFixed(1));
    const textW = (str, size) => Math.max(size * 0.85, String(str).length * size * 0.6);
    // Digits only when every one clears its row neighbour (no squeezing, no overlap).
    const fits = (rows, cw, size) => cw >= size * 0.94 + 12 && rows.every((row) => row.every((s, i) => textW(s, size) + 6 <= cw
      && (i + 1 >= row.length || (textW(s, size) + textW(row[i + 1], size)) * 0.5 + 12 <= cw)));
    const step = (v, mx) => {
      const f = Math.abs(v) / Math.max(1e-6, mx);
      return f < 0.06 ? 0 : f < 0.25 ? 1 : f < 0.5 ? 2 : f < 0.75 ? 3 : 4;
    };
    const flat = (x, y, w, h, tok, fa, a) => S.rect(x, y, w, h, { c: tok, fc: tok, fill: 'solid', fillAlpha: fa, w: 0, wobble: 0, a });
    const frame = (x, y, w, h, tok, sw, a) => S.rect(x, y, w, h, { c: tok, fill: null, w: sw, wobble: 0, a });

    // Isolate Ink.micro occupancy so fixed cell digits never test against an earlier frame's labels.
    const prevOcc = S._microOcc;
    if (hasCell) S._microOcc = { labels: [], boxes: [], lines: [], within: { x: 74, y: 74, w: 1772, h: 932 }, overlaps: [] };
    try {
      S.withNums(state.computed, () => {
        // 1. 5x5 INPUT: solid paper base + flat ink intensity + crisp value digits (paper on dark cells).
        S.label(xLeft + inSize / 2, inY - fs * 0.56 - 4, 'INPUT', { size: fs, c: 'ink', a: rev });
        const inStrs = G.map((row) => row.map(plain));
        const inDigits = hasCell && fits(inStrs, inCell, 34);
        S.g({ reg: true }, () => {
          flat(xLeft, inY, inSize, inSize, base, 1, rev);
          for (let r = 0; r < 5; r++) {
            for (let c = 0; c < 5; c++) {
              const cx = xLeft + c * inCell;
              const cy = inY + r * inCell;
              const f = Math.min(1, Math.abs(G[r][c]) / g.maxAbsIn);
              const inWin = r >= g.row && r < g.row + 3 && c >= g.col && c < g.col + 3;
              const fa = f > 0.02 ? 0.10 + 0.72 * f : 0;
              if (fa > 0) flat(cx, cy, inCell, inCell, 'ink', fa, rev * (inWin ? 1 : 0.78));
              frame(cx, cy, inCell, inCell, 'ink', 1.25, rev * 0.4);
              if (inDigits) {
                M.label(S, inStrs[r][c], [cx + inCell / 2, cy + inCell / 2], {
                  size: 34, c: fa > 0.5 ? base : 'ink', a: rev * (inWin ? 1 : 0.78), font: 'num', anchor: 'middle',
                  preserveCase: true, fixed: true, avoidObstacles: false,
                });
              }
            }
          }
          frame(xLeft, inY, inSize, inSize, 'ink', 'guide', rev);
        });

        // Sliding 3x3 window (c4) wearing the kernel's polarity bars: + bottom (main), - top (opp), paper-backed.
        const wx = xLeft + g.col * inCell;
        const wy = inY + g.row * inCell;
        const ww = 3 * inCell;
        const kMax = Math.max(1e-6, ...K.flat().map(Math.abs));
        S.g({ reg: true }, () => {
          for (let kr = 0; kr < 3; kr++) {
            for (let kc = 0; kc < 3; kc++) {
              const kv = K[kr][kc];
              if (kv === 0) continue;
              const bw = Math.max(8, (inCell - 10) * Math.abs(kv) / kMax);
              const bx = wx + kc * inCell + (inCell - bw) / 2;
              const by = kv > 0 ? wy + (kr + 1) * inCell - 9.5 : wy + kr * inCell + 2.5;
              flat(bx - 2, by - 2, bw + 4, 8.5, base, 0.95, rev);
              flat(bx, by, bw, 4.5, kv > 0 ? main : opp, 0.95, rev);
            }
          }
          frame(wx, wy, ww, ww, 'c4', 'mark', rev);
        });

        // 2. 3x3 MAP: solid paper knockout + 5-step flat main/opp opacity; 3 px c3 frame on the active cell.
        S.label(xRight + outSize / 2, outY - fs * 0.56 - 4, 'MAP', { size: fs, c: 'ink', a: rev });
        S.g({ reg: true }, () => {
          flat(xRight, outY, outSize, outSize, base, 1, rev);
          for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 3; c++) {
              const cx = xRight + c * outCell;
              const cy = outY + r * outCell;
              const val = g.outMap[r][c];
              const sIdx = r * 3 + c <= g.pos ? step(val, g.maxAbsOut) : 0;
              if (sIdx > 0) flat(cx, cy, outCell, outCell, val >= 0 ? main : opp, MAP_STEPS[sIdx], rev);
              frame(cx, cy, outCell, outCell, 'ink', 1.25, rev * 0.4);
            }
          }
          frame(xRight, outY, outSize, outSize, 'ink', 'guide', rev);
          frame(xRight + g.col * outCell, outY + g.row * outCell, outCell, outCell, 'c3', 3, rev);
        });

        // Gutter link: window rows -> active map row (elbow sits in the empty gap between the grids).
        const inRight = xLeft + inSize;
        const wcy = wy + ww / 2;
        const rowCy = outY + (g.row + 0.5) * outCell;
        const ex = inRight + colGap * 0.5;
        const tip = [xRight - 8, rowCy];
        const linkSt = { c: 'c3', w: 'guide', wobble: 0, a: 0.9 * rev };
        S.g({ reg: true }, () => {
          S.path([[inRight + 8, wcy], [ex, wcy], [ex, rowCy], tip], linkSt);
          S.path([[tip[0] - 11, tip[1] - 7], tip, [tip[0] - 11, tip[1] + 7]], linkSt);
        });

        // 3. Bottom band: step counter (left) + signed KERNEL (right), Ink.micro.cell (flat tint fallback, no digits).
        const kLabelY = inY + inSize + botGap + fs * 0.5;
        const kY = kLabelY + fs * 0.56 + 4;
        const kx = xRight + (outSize - kSize) / 2;

        S.val('stepIdx', xLeft + inSize / 2, kY + kSize / 2, {
          size: fs,
          c: 'c4',
          pre: 'STEP ',
          post: ' / 9',
          a: rev,
        });

        S.label(kx + kSize / 2, kLabelY, 'KERNEL', { size: fs, c: 'c4', a: rev });
        const kStrs = K.map((row) => row.map(signed));
        const kDigits = fits(kStrs, kCell, 34);
        S.g({ reg: true }, () => {
          for (let kr = 0; kr < 3; kr++) {
            for (let kc = 0; kc < 3; kc++) {
              const kv = K[kr][kc];
              const cb = { x: kx + kc * kCell, y: kY + kr * kCell, w: kCell, h: kCell };
              if (hasCell) {
                M.cell(S, cb, kv, { maxAbs: kMax, posC: main, negC: opp, text: kStrs[kr][kc], size: 34, showVal: kDigits, a: rev });
              } else {
                flat(cb.x, cb.y, cb.w, cb.h, base, 1, rev);
                if (kv !== 0) flat(cb.x, cb.y, cb.w, cb.h, kv > 0 ? main : opp, 0.10 + 0.18 * Math.abs(kv) / kMax, rev);
                frame(cb.x, cb.y, cb.w, cb.h, 'ink', 1.25, rev * 0.45);
              }
            }
          }
          frame(kx, kY, kSize, kSize, 'c4', 'mark', rev);
        });
      });
    } finally {
      if (hasCell) S._microOcc = prevOcc;
    }
  },
});
