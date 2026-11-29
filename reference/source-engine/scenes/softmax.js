(function (global) {
  'use strict';

  const Ink = global.Ink;

  // Custom part: ragged brush swatch sized for KaTeX math expressions, using a
  // translucent wash + halftone fill so ink-coloured math stays crisp on light and dark palettes.
  Ink.part('mathTag', function (S, p, size) {
    const w = p.w || 220;
    const h = p.h || 92;
    const hw = w * 0.5;
    const hh = h * 0.5;
    const cTok = p.c || 'c4';
    const rot = p.rot != null ? p.rot : -2;
    const a = p.a != null ? p.a : 1;
    const live = p.live != null ? p.live : 0;
    const id = p.id || 'math-tag';

    S.g({ rot, a, live }, () => {
      const x0 = -hw;
      const x1 = hw;
      const y0 = -hh;
      const y1 = hh;
      const teeth = 4;
      const pts = [];

      pts.push([x0 + 4, y0]);
      pts.push([x1 - 4, y0 - 1]);
      for (let i = 0; i <= teeth; i++) {
        const u = i / teeth;
        const jag = (i % 2 === 1 ? 8 : -2) + (S.rnd('mt-r-' + id + '-' + i) - 0.5) * 4;
        pts.push([x1 + jag, S.mix(y0, y1, u)]);
      }
      pts.push([x1 - 4, y1 + 1]);
      pts.push([x0 + 4, y1]);
      for (let i = 0; i <= teeth; i++) {
        const u = 1 - i / teeth;
        const jag = (i % 2 === 1 ? -8 : 2) - (S.rnd('mt-l-' + id + '-' + i) - 0.5) * 4;
        pts.push([x0 + jag, S.mix(y0, y1, u)]);
      }

      S.poly(pts, {
        c: cTok,
        fc: cTok,
        fill: 'solid',
        fillAlpha: S.pal.dark ? 0.20 : 0.12,
        w: 0,
        off: false,
        wobble: 1.0,
        id: id + '-bg',
      });

      S.poly(pts, {
        c: cTok,
        fc: cTok,
        fill: 'shade',
        shadeFlat: 0,
        w: 'guide',
        off: true,
        offX: 6,
        offY: 6,
        wobble: 1.1,
        id: id + '-fg',
      });

      S.math(0, 0, p.latex || '', {
        size: size || 72,
        c: 'ink',
        anchor: 'middle',
        id: id + '-math',
      });
    });
  });

  function sampleCubic(p0, p1, p2, p3, steps) {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const m = 1 - u;
      const m2 = m * m;
      const u2 = u * u;
      pts.push([
        m2 * m * p0[0] + 3 * m2 * u * p1[0] + 3 * m * u2 * p2[0] + u2 * u * p3[0],
        m2 * m * p0[1] + 3 * m2 * u * p1[1] + 3 * m * u2 * p2[1] + u2 * u * p3[1],
      ]);
    }
    return pts;
  }

  // Custom part: hand-drawn horizontal curly brace pointing downward at its midpoint cusp.
  Ink.part('brace', function (S, p) {
    const w = p.w != null ? p.w : 250;
    const h = p.h != null ? p.h : 28;
    const hw = w * 0.5;
    const cTok = p.c || 'ink';
    const draw = p.draw != null ? p.draw : 1;
    const a = p.a != null ? p.a : 1;
    const live = p.live != null ? p.live : 0;
    const id = p.id || 'brace';

    const seg1 = sampleCubic([-hw, 0], [-hw, h * 0.60], [-hw + 28, h * 0.52], [-hw * 0.5, h * 0.52], 10);
    const seg2 = sampleCubic([-hw * 0.5, h * 0.52], [-22, h * 0.52], [-3, h * 0.58], [0, h], 10);
    const leftPts = seg1.concat(seg2.slice(1));
    const rightPts = leftPts.map(([px, py]) => [-px, py]);

    S.path(leftPts, {
      c: cTok,
      w: 'mark',
      draw,
      a,
      live,
      wobble: 0.9,
      id: id + '-l',
    });
    S.path(rightPts, {
      c: cTok,
      w: 'mark',
      draw,
      a,
      live,
      wobble: 0.9,
      id: id + '-r',
    });
  });

  function fmtDec(v, dec) {
    const eps = 0.5 * Math.pow(10, -dec);
    return (Math.abs(v) < eps ? 0 : v).toFixed(dec);
  }

  function drawCellBar(S, x, y, w, h, col, isNeg, a, opts) {
    if (w < 2.5 || a <= 0.002) return;
    const o = opts || {};
    S.rect(x, y, w, h, {
      c: col,
      fc: col,
      fill: isNeg ? 'hatch' : 'solid',
      w: o.w !== undefined ? o.w : 0,
      r: o.r != null ? o.r : 4,
      off: true,
      a,
      live: o.live || 0,
      id: o.id,
    });
  }

  Ink.scene({
    id: 'softmax',
    dur: 18,
    seed: 11,
    layout: 'solo',
    title: null,
    draw(S, t) {
      // Source inputs (only numbers typed; all downstream values computed each frame)
      const S_VALS = [0.80, -0.50, 0.10];
      const TAU = 0.5;
      const ROW_COLS = ['c1', 'c2', 'c4'];
      const ROW_STICKERS = ['fox_positive', 'owl_negative', 'crow_negative'];

      const uVals = S_VALS.map((v) => v / TAU);
      const wVals = uVals.map((v) => Math.exp(v));
      const wSum = wVals[0] + wVals[1] + wVals[2];
      const shares = wVals.map((v) => v / wSum);

      const maxAbsS = Math.max(...S_VALS.map(Math.abs));
      const maxAbsU = Math.max(...uVals.map(Math.abs));
      const maxAbsW = Math.max(...wVals.map(Math.abs));

      // Single continuous driver: step in [0, 4]
      let step;
      if (t < 2.0) {
        step = 0;
      } else if (t < 5.0) {
        step = S.tw(t, 2.0, 5.0, 'lin');
      } else if (t < 5.5) {
        step = 1;
      } else if (t < 9.0) {
        step = 1 + S.tw(t, 5.5, 9.0, 'lin');
      } else if (t < 10.5) {
        step = 2;
      } else if (t < 13.0) {
        step = 2 + S.tw(t, 10.5, 13.0, 'lin');
      } else if (t < 15.5) {
        step = 3 + S.tw(t, 13.0, 15.5, 'lin');
      } else {
        step = 4;
      }

      const TABLE_X = 200;
      const COL0_W = 200;
      const COL_W = 330;
      const TABLE_RIGHT = TABLE_X + COL0_W + COL_W * 4;
      const colX = (c) => TABLE_X + COL0_W + (c - 1) * COL_W;

      const HEADER_Y = 208;
      const HEADER_RULE_Y = 250;
      const ROW_Y0 = 260;
      const ROW_H = 180;
      const rowCy = (r) => ROW_Y0 + ROW_H * 0.5 + r * ROW_H;
      const rowNumY = (r) => ROW_Y0 + r * ROW_H + 62;
      const rowBarY = (r) => ROW_Y0 + r * ROW_H + 123;

      const BAR_PAD_X = 24;
      const BAR_MAX_W = 270;
      const BAR_H = 26;
      const NUM_PAD_X = 24;
      const TAG_Y = 118;

      const STACK_X = 430;
      const STACK_W = 900;
      const STACK_Y = 860;
      const STACK_H = 80;

      const p01 = S.clamp(step, 0, 1);
      const p12 = S.clamp(step - 1, 0, 1);
      const p23 = S.clamp(step - 2, 0, 1);
      const p34 = S.clamp(step - 3, 0, 1);

      const pFocus = S.tw(t, 14.90, 15.85, 'out');

      // 1. Horizontal felt rules only (no boxes)
      S.line(TABLE_X, HEADER_RULE_Y, TABLE_RIGHT, HEADER_RULE_Y, {
        c: 'ink',
        w: 'mark',
        draw: S.tw(t, 0.0, 0.65, 'io'),
        id: 'rule-header',
      });
      S.line(TABLE_X, ROW_Y0 + ROW_H, TABLE_RIGHT, ROW_Y0 + ROW_H, {
        c: 'mute',
        w: 'guide',
        draw: S.tw(t, 0.12, 0.75, 'io'),
        id: 'rule-row0',
      });
      S.line(TABLE_X, ROW_Y0 + ROW_H * 2, TABLE_RIGHT, ROW_Y0 + ROW_H * 2, {
        c: 'mute',
        w: 'guide',
        draw: S.tw(t, 0.24, 0.85, 'io'),
        id: 'rule-row1',
      });

      // 2. Row medallions (0.25-1.06s)
      for (let r = 0; r < 3; r++) {
        const pMed = S.tw(t, 0.25 + r * 0.22, 0.62 + r * 0.22, 'back');
        if (pMed > 0.01) {
          S.g(
            {
              x: TABLE_X + COL0_W * 0.5,
              y: rowCy(r),
              scale: S.mix(0.65, 1, pMed),
              a: S.clamp(pMed, 0, 1),
            },
            () => {
              S.part('medallion', 0, 0, 140, {
                c: ROW_COLS[r],
                fill: 'shade',
                sticker: ROW_STICKERS[r],
                id: 'med-' + r,
              });
            }
          );
        }
      }

      // Compute per-row timing parameters once for consistent bar/text layering
      const rowState = [];
      for (let r = 0; r < 3; r++) {
        const pBar1 = S.tw(t, 0.55 + r * 0.25, 1.00 + r * 0.25, 'out');
        const pNum1 = S.tw(t, 0.62 + r * 0.25, 0.98 + r * 0.25, 'out');

        const st01 = 0.12 + r * (0.5 / 3.0);
        const en01 = st01 + 0.80 / 3.0;
        const pSlide12 = S.tw(p01, st01, en01, 'io');
        const pBar2 = S.tw(p01, en01 - 0.10 / 3.0, en01 + 0.65 / 3.0, 'out');

        const st12 = 0.14 + r * (0.5 / 3.5);
        const en12 = st12 + 0.90 / 3.5;
        const pSlide23 = S.tw(p12, st12, en12, 'io');
        const pBar3 = S.tw(p12, en12 - 0.10 / 3.5, en12 + 0.90 / 3.5, 'out');

        const st23 = 0.10 + r * (0.5 / 2.5);
        const en23 = st23 + 0.65 / 2.5;
        const pSlide34 = S.tw(p23, st23, en23, 'io');
        const pBar4 = S.tw(p23, en23 - 0.10 / 2.5, en23 + 0.45 / 2.5, 'out');

        rowState.push({
          pBar1,
          pNum1,
          st01,
          pSlide12,
          pBar2,
          st12,
          pSlide23,
          pBar3,
          st23,
          pSlide34,
          pBar4,
        });
      }

      // 3. Cell shelf bars (Cols 1-3) below digits
      for (let r = 0; r < 3; r++) {
        const rs = rowState[r];
        const col = ROW_COLS[r];
        const barY = rowBarY(r);

        const dim1 = S.mix(1, 0.55, S.tw(p01, rs.st01, rs.st01 + 0.15, 'out'));
        const w1 = (Math.abs(S_VALS[r]) / maxAbsS) * BAR_MAX_W * rs.pBar1;
        drawCellBar(S, colX(1) + BAR_PAD_X, barY, w1, BAR_H, col, S_VALS[r] < 0, dim1, {
          id: 'bar1-' + r,
        });

        const dim2 = S.mix(1, 0.55, S.tw(p12, rs.st12, rs.st12 + 0.15, 'out'));
        const w2 = (Math.abs(uVals[r]) / maxAbsU) * BAR_MAX_W * rs.pBar2;
        drawCellBar(S, colX(2) + BAR_PAD_X, barY, w2, BAR_H, col, uVals[r] < 0, dim2, {
          id: 'bar2-' + r,
        });

        const dim3 = S.mix(1, 0.55, S.tw(p23, rs.st23, rs.st23 + 0.15, 'out'));
        const w3 = (wVals[r] / maxAbsW) * BAR_MAX_W * rs.pBar3;
        drawCellBar(S, colX(3) + BAR_PAD_X, barY, w3, BAR_H, col, false, dim3, {
          id: 'bar3-' + r,
        });
      }

      // 4. Stacked bar target track & Col 4 -> Stacked Bar morph (13.0-15.5s)
      if (p34 > 0.01) {
        S.rect(STACK_X, STACK_Y, STACK_W, STACK_H, {
          c: 'mute',
          w: 'guide',
          dash: true,
          fill: null,
          r: 2,
          a: S.tw(p34, 0.02, 0.18, 'out') * 0.65,
          id: 'stack-track',
        });
      }

      const stackW = shares.map((sh) => sh * STACK_W);
      const stackX = [
        STACK_X,
        STACK_X + stackW[0],
        STACK_X + stackW[0] + stackW[1],
      ];

      for (let r = 0; r < 3; r++) {
        const rs = rowState[r];
        const col = ROW_COLS[r];
        const uDrop = S.tw(p34, 0.06 + r * 0.18, 0.42 + r * 0.18, 'out');
        const uGrow = S.tw(uDrop, 0.65, 1.0, 'io');
        const bx = S.mix(colX(4) + BAR_PAD_X, stackX[r], uDrop);
        const by = S.mix(rowBarY(r), STACK_Y, uDrop) + 32 * Math.sin(Math.PI * uDrop);
        const bw = S.mix(shares[r] * BAR_MAX_W * rs.pBar4, stackW[r], uGrow);
        const bh = S.mix(BAR_H, STACK_H, uGrow);
        const br = S.mix(4, 2, uDrop);
        const liveVal = r === 0 ? pFocus : 0;
        const strokeW = uDrop > 0.25
          ? (r === 0 && pFocus > 0.15 ? 'hero' : 'mark')
          : 0;

        drawCellBar(S, bx, by, bw, bh, col, false, 1, {
          w: strokeW,
          r: br,
          live: liveVal,
          id: 'bar4-' + r,
        });
      }

      if (pFocus > 0.01) {
        S.line(STACK_X, STACK_Y + STACK_H + 18, STACK_X + stackW[0], STACK_Y + STACK_H + 18, {
          c: 'c1',
          w: 'mark',
          draw: pFocus,
          live: pFocus,
          id: 'live-seg-ul',
        });
      }

      // 5. Column headers (math, size 72)
      const colHeaders = [
        { c: 1, latex: 's', a: S.tw(t, 0.25, 0.65, 'out'), id: 'hdr-1' },
        { c: 2, latex: 's/\\cd{\\tau}', a: S.tw(step, 0.02, 0.14, 'out'), id: 'hdr-2' },
        { c: 3, latex: 'e^{s/\\cd{\\tau}}', a: S.tw(step, 1.02, 1.14, 'out'), id: 'hdr-3' },
        { c: 4, latex: 'p', a: S.tw(step, 2.02, 2.14, 'out'), id: 'hdr-4' },
      ];
      for (const hdr of colHeaders) {
        if (hdr.a > 0.01) {
          S.math(colX(hdr.c) + COL_W * 0.5, HEADER_Y, hdr.latex, {
            size: 72,
            c: 'ink',
            anchor: 'middle',
            a: hdr.a,
            id: hdr.id,
          });
        }
      }

      // 6. Operation tags above column gaps (math, size 80, c4 brush swatch)
      const opTags = [
        {
          x: colX(2),
          latex: '\\div\\,\\cd{' + TAU + '}',
          w: 236,
          pIn: S.tw(step, 0.0, 0.14, 'back'),
          dim: S.mix(1, 0.55, S.tw(step, 1.0, 1.15, 'out')),
          id: 'tag-div-tau',
        },
        {
          x: colX(3),
          latex: 'e^{x}',
          w: 136,
          pIn: S.tw(step, 1.0, 1.12, 'back'),
          dim: S.mix(1, 0.55, S.tw(step, 2.0, 2.15, 'out')),
          id: 'tag-exp',
        },
        {
          x: colX(4),
          latex: '\\div\\,\\Sigma',
          w: 196,
          pIn: S.tw(step, 2.0, 2.14, 'back'),
          dim: S.mix(1, 0.55, S.tw(step, 3.0, 3.15, 'out')),
          id: 'tag-div-sum',
        },
      ];
      for (const tg of opTags) {
        if (tg.pIn > 0.01) {
          S.g(
            {
              x: tg.x,
              y: TAG_Y,
              scale: S.mix(0.84, 1.0, tg.pIn),
              a: S.clamp(tg.pIn, 0, 1) * tg.dim,
            },
            () => {
              S.part('mathTag', 0, 0, 80, {
                latex: tg.latex,
                c: 'c4',
                w: tg.w,
                h: 88,
                rot: -2,
                id: tg.id,
              });
            }
          );
        }
      }

      // 7. Brace + sum under Column 3 (9.5-10.5s; fades cleanly before stacked bar enters)
      const pBraceDraw = S.tw(t, 9.50, 10.05, 'io');
      const pSumIn = S.tw(t, 9.85, 10.40, 'out');
      const pBraceOut = 1 - S.tw(t, 12.95, 13.40, 'in');
      const sumCenterX = colX(3) + BAR_PAD_X + BAR_MAX_W * 0.5;

      if (pBraceDraw * pBraceOut > 0.01) {
        S.part('brace', sumCenterX, 800, 100, {
          w: 270,
          h: 26,
          c: 'ink',
          draw: pBraceDraw,
          a: pBraceOut,
          id: 'sum-brace',
        });
      }
      if (pSumIn * pBraceOut > 0.01) {
        S.math(sumCenterX, 868, '\\Sigma = ' + fmtDec(wSum, 2), {
          size: 60,
          c: 'ink',
          anchor: 'middle',
          a: pSumIn * pBraceOut,
          id: 'sum-math',
        });
      }

      // 8. Cell numbers and overlap-free traveling numbers (size 84, font 'num')
      const numOpts = (a) => ({
        size: 84,
        c: 'ink',
        anchor: 'start',
        font: 'num',
        a,
      });

      for (let r = 0; r < 3; r++) {
        const rs = rowState[r];
        const ny = rowNumY(r);
        const x1 = colX(1) + NUM_PAD_X;
        const x2 = colX(2) + NUM_PAD_X;
        const x3 = colX(3) + NUM_PAD_X;
        const x4 = colX(4) + NUM_PAD_X;

        // Col 1 (s): suppressed while sliding copy clears the cell, then returns dimmed to 55%
        if (rs.pSlide12 <= 0.001) {
          if (rs.pNum1 > 0.01) {
            S.label(x1, ny, fmtDec(S_VALS[r], 2), numOpts(rs.pNum1));
          }
        } else if (rs.pSlide12 >= 0.78) {
          S.label(x1, ny, fmtDec(S_VALS[r], 2), numOpts(0.55 * S.tw(rs.pSlide12, 0.78, 0.96, 'out')));
        }

        // Slide 1 -> 2 (rolling s -> u)
        if (rs.pSlide12 > 0.001 && rs.pSlide12 < 0.999) {
          const tx = S.mix(x1, x2, rs.pSlide12);
          S.label(tx, ny, fmtDec(S.mix(S_VALS[r], uVals[r], rs.pSlide12), 2), numOpts(1));
        }

        // Col 2 (u)
        if (rs.pSlide12 >= 0.999) {
          if (rs.pSlide23 <= 0.001) {
            S.label(x2, ny, fmtDec(uVals[r], 2), numOpts(1));
          } else if (rs.pSlide23 >= 0.78) {
            S.label(x2, ny, fmtDec(uVals[r], 2), numOpts(0.55 * S.tw(rs.pSlide23, 0.78, 0.96, 'out')));
          }
        }

        // Slide 2 -> 3 (rolling u -> w)
        if (rs.pSlide23 > 0.001 && rs.pSlide23 < 0.999) {
          const tx = S.mix(x2, x3, rs.pSlide23);
          S.label(tx, ny, fmtDec(S.mix(uVals[r], wVals[r], rs.pSlide23), 2), numOpts(1));
        }

        // Col 3 (w)
        if (rs.pSlide23 >= 0.999) {
          if (rs.pSlide34 <= 0.001) {
            S.label(x3, ny, fmtDec(wVals[r], 2), numOpts(1));
          } else if (rs.pSlide34 >= 0.78) {
            S.label(x3, ny, fmtDec(wVals[r], 2), numOpts(0.55 * S.tw(rs.pSlide34, 0.78, 0.96, 'out')));
          }
        }

        // Slide 3 -> 4 (rolling w -> share%)
        if (rs.pSlide34 > 0.001 && rs.pSlide34 < 0.999) {
          const tx = S.mix(x3, x4, rs.pSlide34);
          const slideStr = rs.pSlide34 < 0.55
            ? fmtDec(wVals[r] / S.mix(1, wSum, rs.pSlide34 / 0.55), 2)
            : Math.round(shares[r] * 100) + '%';
          S.label(tx, ny, slideStr, numOpts(1));
        }

        // Col 4 (p)
        if (rs.pSlide34 >= 0.999) {
          S.label(x4, ny, Math.round(shares[r] * 100) + '%', numOpts(1));
        }
      }

      // 9. Hero number (14.5-18.0s): row 0's share as whole percent
      const pHeroIn = S.tw(t, 14.50, 15.30, 'back');
      if (pHeroIn > 0.01) {
        S.g(
          {
            x: 1560,
            y: 900,
            scale: S.mix(0.84, 1.0, pHeroIn),
            a: S.clamp(pHeroIn, 0, 1),
          },
          () => {
            S.num(0, 0, shares[0] * 100, {
              dec: 0,
              unit: '%',
              size: 150,
              c: 'c1',
              hl: true,
              live: pFocus,
              id: 'hero-share',
            });
          }
        );
      }
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
