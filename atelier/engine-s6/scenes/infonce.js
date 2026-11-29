(function (global) {
  'use strict';

  const Ink = global.Ink;

  Ink.part('shareBar', function (S, p, size) {
    const w = size || 1160;
    const h = p.h || 140;
    const frac = S.clamp(p.frac != null ? p.frac : 0.5, 0, 1);
    const drawBar = p.drawBar != null ? p.drawBar : 1;
    const fillA = p.fillA != null ? p.fillA : 1;
    const live1 = p.live1 || 0;
    const live2 = p.live2 || 0;
    const ul1 = p.ul1 != null ? p.ul1 : 1;
    const ul2 = p.ul2 != null ? p.ul2 : 1;

    const w1 = w * frac;
    const w2 = w - w1;

    if (fillA > 0.005) {
      if (w1 >= 1) {
        S.rect(0, 0, w1, h, {
          c: 'c1',
          fc: 'c1',
          fill: 'solid',
          w: 0,
          off: true,
          r: 0,
          wobble: Math.min(1.0, w1 * 0.15),
          a: fillA,
          live: live1,
          id: 'share-c1',
        });
      }
      if (w2 >= 1) {
        S.rect(w1, 0, w2, h, {
          c: 'c2',
          fc: 'c2',
          fill: 'hatch',
          w: 0,
          off: true,
          r: 0,
          wobble: Math.min(1.0, w2 * 0.15),
          a: fillA,
          live: live2,
          id: 'share-c2',
        });
      }
      if (w1 > 5 && w2 > 5) {
        S.line(w1, 0, w1, h, {
          c: 'ink',
          w: 'guide',
          a: fillA,
          live: Math.max(live1, live2),
          id: 'share-split',
        });
      }
    }

    if (drawBar > 0.005) {
      S.rect(0, 0, w, h, {
        c: 'ink',
        fill: null,
        w: 'mark',
        r: 4,
        draw: drawBar,
        id: 'share-frame',
      });
    }

    if (live1 > 0.02 && ul1 > 0.01 && w1 > 8) {
      S.line(4, h + 22, w1 - 4, h + 22, {
        c: 'c1',
        w: 'hero',
        draw: ul1,
        a: live1,
        live: live1,
        id: 'share-ul1',
      });
    }
    if (live2 > 0.02 && ul2 > 0.01 && w2 > 8) {
      S.line(w1 + 4, h + 22, w - 4, h + 22, {
        c: 'c2',
        w: 'hero',
        draw: ul2,
        a: live2,
        live: live2,
        id: 'share-ul2',
      });
    }
  });

  Ink.scene({
    id: 'infonce',
    dur: 18,
    seed: 13,
    layout: 'solo',
    title: null,
    draw(S, t) {
      // Single driver: temperature tau
      const sp = 0.80;
      const sn = -0.50;
      let tau;
      if (t < 9.0) {
        tau = 1.00;
      } else if (t < 12.5) {
        tau = S.mix(1.00, 0.20, S.tw(t, 9.0, 12.5, 'io'));
      } else if (t < 13.8) {
        tau = 0.20;
      } else if (t < 15.8) {
        tau = S.mix(0.20, 1.00, S.tw(t, 13.8, 15.8, 'io'));
      } else {
        tau = 1.00;
      }

      const wp = Math.exp(sp / tau);
      const wn = Math.exp(sn / tau);
      const p = wp / (wp + wn);
      const L = -Math.log(p);
      const pctP = Math.round(p * 100);
      const pctN = 100 - pctP;
      const dialV = S.clamp((tau - 0.10) / 1.00, 0, 1);

      // Spotlight weights (0..1)
      const liveNum = S.tw(t, 3.0, 3.4, 'out') * (1 - S.tw(t, 5.25, 5.5, 'in'));
      const liveDen = S.tw(t, 5.5, 5.9, 'out') * (1 - S.tw(t, 7.75, 8.0, 'in'));
      const liveTau = S.tw(t, 8.0, 8.4, 'out') * (1 - S.tw(t, 12.75, 13.0, 'in'));
      const liveLoss = S.tw(t, 13.0, 13.4, 'out') * (1 - S.tw(t, 15.8, 16.15, 'io'));

      const ul1 = S.tw(t, 3.15, 4.75, 'io');
      const ul2 = S.tw(t, 5.65, 7.25, 'io');
      const pop1 = 1 + 0.06 * S.pulse(t, 3.25, 4.25);
      const pop2 = 1 + 0.06 * S.pulse(t, 5.75, 6.75);

      // 0.0-2.0: Equation reveals left to right; 3.0-16.0: Spotlights; 16-18: Full lit
      const aEq = S.tw(t, 0.0, 0.25, 'out');
      let eqLatex;
      if (t < 0.30) {
        eqLatex = '\\cc{L} \\mathrel{\\phantom{=}} \\phantom{-\\ln \\frac{\\exp(s^+/\\tau)}{\\exp(s^+/\\tau) + \\exp(s^-/\\tau)}}';
      } else if (t < 0.60) {
        eqLatex = '\\cc{L} = \\phantom{-\\ln \\frac{\\exp(s^+/\\tau)}{\\exp(s^+/\\tau) + \\exp(s^-/\\tau)}}';
      } else if (t < 0.95) {
        eqLatex = '\\cc{L} = -\\ln \\phantom{\\frac{\\exp(s^+/\\tau)}{\\exp(s^+/\\tau) + \\exp(s^-/\\tau)}}';
      } else if (t < 1.25) {
        eqLatex = '\\cc{L} = -\\ln \\frac{\\phantom{\\exp(s^+/\\tau)}}{\\phantom{\\exp(s^+/\\tau) + \\exp(s^-/\\tau)}}';
      } else if (t < 1.55) {
        eqLatex = '\\cc{L} = -\\ln \\frac{\\exp(\\ca{s^+}/\\cd{\\tau})}{\\phantom{\\exp(s^+/\\tau) + \\exp(s^-/\\tau)}}';
      } else if (t < 1.80) {
        eqLatex = '\\cc{L} = -\\ln \\frac{\\exp(\\ca{s^+}/\\cd{\\tau})}{\\exp(\\ca{s^+}/\\cd{\\tau}) \\mathbin{\\phantom{+}} \\phantom{\\exp(s^-/\\tau)}}';
      } else if (t < 3.0) {
        eqLatex = '\\cc{L} = -\\ln \\frac{\\exp(\\ca{s^+}/\\cd{\\tau})}{\\exp(\\ca{s^+}/\\cd{\\tau}) + \\exp(\\cb{s^-}/\\cd{\\tau})}';
      } else if (t < 5.5) {
        eqLatex = '\\cc{L} = -\\ln \\frac{\\lv{\\exp(\\ca{s^+}/\\cd{\\tau})}}{\\mu{\\exp(s^+/\\tau) + \\exp(s^-/\\tau)}}';
      } else if (t < 8.0) {
        eqLatex = '\\cc{L} = -\\ln \\frac{\\mu{\\exp(s^+/\\tau)}}{\\mu{\\exp(s^+/\\tau)} \\mathbin{\\mu{+}} \\lv{\\exp(\\cb{s^-}/\\cd{\\tau})}}';
      } else if (t < 13.0) {
        eqLatex = '\\cc{L} = -\\ln \\frac{\\mu{\\exp(s^+/}\\cd{\\lv{\\tau}}\\mu{)}}{\\mu{\\exp(s^+/}\\cd{\\lv{\\tau}}\\mu{)} \\mathbin{\\mu{+}} \\mu{\\exp(s^-/}\\cd{\\lv{\\tau}}\\mu{)}}';
      } else if (t < 16.0) {
        eqLatex = '\\cc{L} = \\lv{-\\ln}\\,\\frac{\\mu{\\exp(s^+/\\tau)}}{\\mu{\\exp(s^+/\\tau) + \\exp(s^-/\\tau)}}';
      } else {
        eqLatex = '\\cc{L} = -\\ln \\frac{\\exp(\\ca{s^+}/\\cd{\\tau})}{\\exp(\\ca{s^+}/\\cd{\\tau}) + \\exp(\\cb{s^-}/\\cd{\\tau})}';
      }

      if (aEq > 0.005) {
        S.dim(false, () => {
          S.math(960, 290, eqLatex, {
            size: 112,
            anchor: 'middle',
            c: 'ink',
            a: aEq,
            id: 'eq',
          });
        });
      }

      // 2.0-3.0: Share bar + score labels + percents
      const barX = 480;
      const barY = 610;
      const barW = 1160;
      const barH = 140;
      const drawBar = S.tw(t, 2.0, 2.85, 'io');
      const fillA = S.tw(t, 2.15, 2.95, 'io');
      const lblA = S.tw(t, 2.45, 2.95, 'out');

      if (drawBar > 0.005) {
        S.part('shareBar', barX, barY, barW, {
          h: barH,
          frac: p,
          drawBar,
          fillA,
          live1: liveNum,
          live2: liveDen,
          ul1,
          ul2,
        });
      }

      if (lblA > 0.005) {
        const drawSp = () => {
          S.math(barX, 462, '\\ca{s^+}=0.80', {
            size: 56,
            anchor: 'start',
            c: 'ink',
            a: lblA,
            id: 'lbl-sp',
          });
        };
        if (liveNum > 0.01) {
          S.dim(false, drawSp);
        } else {
          drawSp();
        }

        const drawSn = () => {
          S.math(barX + barW, 462, '\\cb{s^-}=-0.50', {
            size: 56,
            anchor: 'end',
            c: 'ink',
            a: lblA,
            id: 'lbl-sn',
          });
        };
        if (liveDen > 0.01) {
          S.dim(false, drawSn);
        } else {
          drawSn();
        }

        const w1 = barW * p;
        const w2 = barW - w1;
        const x2 = Math.min(barX + w1 + w2 * 0.5, barX + barW - 50);
        const x1 = Math.max(barX + 95, Math.min(barX + w1 * 0.5, x2 - 220));

        S.g({ x: x1, y: 548, scale: pop1 }, () => {
          S.label(0, 0, pctP + '%', {
            size: 80,
            c: 'c1',
            font: 'num',
            anchor: 'middle',
            a: lblA,
            live: liveNum,
          });
        });

        S.g({ x: x2, y: 548, scale: pop2 }, () => {
          S.label(0, 0, pctN + '%', {
            size: 80,
            c: 'c2',
            font: 'num',
            anchor: 'middle',
            a: lblA,
            live: liveDen,
          });
        });
      }

      // 8.0-8.6: Dial and tau readout
      const pDialPop = S.tw(t, 8.0, 8.6, 'back');
      const aDial = S.tw(t, 8.0, 8.45, 'out');
      const aTauLbl = S.tw(t, 8.25, 8.70, 'out');

      if (aDial > 0.005) {
        S.g({ x: 250, y: 680, scale: S.mix(0.65, 1, pDialPop), a: aDial }, () => {
          S.part('dial', 0, 0, 280, { v: dialV, c: 'c4', live: liveTau });
        });
      }
      if (aTauLbl > 0.005) {
        S.math(250, 895, '\\cd{\\tau}=' + tau.toFixed(2), {
          size: 68,
          anchor: 'middle',
          c: 'c4',
          a: aTauLbl,
          live: liveTau,
          id: 'lbl-tau',
        });
      }

      // 13.0-13.6: Loss readout
      const pLoss = S.tw(t, 13.0, 13.55, 'out');
      const aLoss = S.tw(t, 13.0, 13.40, 'out');
      if (aLoss > 0.005) {
        const lossY = S.mix(885, 870, pLoss); // the hero patch runs 0.5 H below the baseline: keep it off the frame
        const lossMathW = 191;
        const lossGap = 34;
        const lossNumW = S.num(0, 0, 0.24, { dec: 2, size: 160, c: 'c3', hl: false, a: 0 }).w;
        const lossLeft = 960 - (lossMathW + lossGap + lossNumW) * 0.5;
        S.math(lossLeft + lossMathW, lossY, '\\cc{L}=', {
          size: 110,
          anchor: 'end',
          c: 'c3',
          a: aLoss,
          live: liveLoss,
          id: 'lbl-loss',
        });
        S.num(lossLeft + lossMathW + lossGap, lossY, L, {
          dec: 2,
          size: 160,
          anchor: 'start',
          c: 'c3',
          hl: true,
          a: aLoss,
          live: liveLoss,
          id: 'loss-num',
        });
      }
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
