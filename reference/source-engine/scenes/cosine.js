(function (global) {
  'use strict';

  const Ink = global.Ink;

  Ink.scene({
    id: 'cosine',
    dur: 12,
    seed: 7,
    layout: 'hero+read',
    title: null,
    draw(S, t) {
      const cx = 720;
      const cy = 560;
      const R = 350;
      const MED = 170; // tip medallion size
      const MED_GAP = 30; // circle -> medallion edge (R + 30 + 85 = R + 115)
      const TOP = 60; // medallions stay inside the frame

      // Single driver: angle th (degrees, CCW from +x)
      let th;
      if (t < 3.4) {
        th = 150;
      } else if (t < 5.6) {
        th = S.mix(150, 90, S.tw(t, 3.4, 5.6, 'io'));
      } else if (t < 6.6) {
        th = 90;
      } else if (t < 9.4) {
        th = S.mix(90, 25, S.tw(t, 6.6, 9.4, 'io'));
      } else {
        th = 25 - 2 * S.pulse(t, 9.4, 10.2);
      }

      const rad = (th * Math.PI) / 180;
      const cos = Math.abs(th - 90) < 1e-6 ? 0 : Math.cos(rad);
      const sin = Math.sin(rad);
      const signCol = cos < 0 ? 'c2' : 'c1';

      // Arrow tips sit on the circle.
      const zx = cx + R * cos;
      const zy = cy - R * sin;

      // Medallion along a direction: size 170 at radius R + 115; near straight up the
      // frame is too close, so it shrinks just enough to stay inside (gap to circle kept).
      const medAt = (s) => {
        let size = MED;
        if (s > 0) {
          size = Math.min(MED, (cy - TOP - s * (R + MED_GAP)) / ((1 + s) * 0.5));
        }
        return { size, dist: R + MED_GAP + size * 0.5 };
      };

      // 0.0-1.2: faint mute cross + unit circle
      const pCross = S.tw(t, 0.0, 0.9, 'io');
      const pCircle = S.tw(t, 0.0, 1.2, 'io');
      const arm = R + 28;
      S.line(cx - arm, cy, cx + arm, cy, {
        c: 'mute', w: 'guide', dash: true, draw: pCross, a: 0.72, id: 'axis-x',
      });
      S.line(cx, cy - arm, cx, cy + arm, {
        c: 'mute', w: 'guide', dash: true, draw: pCross, a: 0.72, id: 'axis-y',
      });
      S.circle(cx, cy, R, {
        c: 'ink', w: 'mark', fill: null, draw: pCircle, id: 'unit-circle',
      });

      // 2.6+: wedge, drop line, cast shadow on the floor (under the arrows)
      // Floor for the cast shadow. Brief says 58 px below the axis; at 58 the bar runs
      // through label a (48 px below the arrow), so the bar's top sits at 84.
      const FLOOR = cy + 84; // top of the shadow bar
      const BAR_H = 34;
      const pAux = S.tw(t, 2.6, 3.4, 'out');
      if (pAux > 0.01) {
        S.wedge(cx, cy, 130, 0, th, {
          c: signCol, fc: signCol, fill: 'shade', w: 'guide', wobble: 0, a: pAux, id: 'angle-wedge',
        });

        // Shadow bar: length === R * |cos| for all t >= 3.4
        const barLen = R * Math.abs(cos) * pAux;
        const farX = cx + (cos >= 0 ? barLen : -barLen);
        if (barLen >= 1.5) {
          S.rect(Math.min(cx, farX), FLOOR, barLen, BAR_H, {
            c: 'ink', fc: signCol, fill: 'solid', w: 'mark', r: 4, off: true, id: 'shadow-bar',
          });
        }

        // Dashed drop line from z's tip down to the bar's far end
        if (Math.abs(FLOOR - zy) > 2) {
          S.line(zx, zy, zx, FLOOR, {
            c: 'mute', w: 'guide', dash: true, draw: pAux, id: 'drop-line',
          });
        }
      }

      // 1.0-1.8: anchor arrow a along +x, medallion, math label
      const pAnchor = S.tw(t, 1.0, 1.75, 'out');
      if (pAnchor > 0.01) {
        S.arrow(cx, cy, cx + R, cy, { c: 'c4', w: 'hero', draw: pAnchor, id: 'arrow-a' });
      }
      const pMedA = S.tw(t, 1.45, 1.80, 'back');
      if (pMedA > 0.01) {
        const mA = medAt(0);
        S.g({ x: cx + mA.dist, y: cy, scale: S.mix(0.65, 1, pMedA), a: S.clamp(pMedA, 0, 1) }, () => {
          S.part('medallion', 0, 0, mA.size, { c: 'c4', fill: 'shade', sticker: 'fox_anchor', id: 'med-a' });
        });
        // Beside the middle of a, 48 px along the normal, away from the wedge (below).
        S.math(cx + R * 0.5, cy + 48, '\\cd{a}', {
          size: 80, anchor: 'middle', c: 'c4', a: S.tw(t, 1.50, 1.80, 'out'), id: 'lbl-a',
        });
      }

      // 1.8-2.8: arrow z at angle th, medallion, math label
      const pZ = S.tw(t, 1.8, 2.55, 'out');
      if (pZ > 0.01) {
        S.arrow(cx, cy, zx, zy, { c: signCol, w: 'hero', draw: pZ, id: 'arrow-z' });
      }
      const pMedZ = S.tw(t, 2.35, 2.80, 'back');
      if (pMedZ > 0.01) {
        const mZ = medAt(sin);
        S.g({
          x: cx + mZ.dist * cos, y: cy - mZ.dist * sin, scale: S.mix(0.65, 1, pMedZ), a: S.clamp(pMedZ, 0, 1),
        }, () => {
          S.part('medallion', 0, 0, mZ.size, { c: signCol, fill: 'shade', sticker: 'fox_positive', id: 'med-z' });
        });
        // Beside the middle of z, 48 px along the normal on the side away from the wedge
        // (the wedge spans 0..th, so "away" is the +90 deg normal: (-sin, -cos) on screen).
        S.math(cx + R * 0.5 * cos - 48 * sin, cy - R * 0.5 * sin - 48 * cos, cos < 0 ? '\\cb{z}' : '\\ca{z}', {
          size: 80, anchor: 'middle', c: signCol, a: S.tw(t, 2.40, 2.80, 'out'), id: 'lbl-z',
        });
      }

      // 5.6-6.6: "no shadow" hand note near the centre
      if (t >= 5.6 && t <= 6.65) {
        const pIn = S.tw(t, 5.65, 5.95, 'back');
        const pOut = 1 - S.tw(t, 6.32, 6.60, 'in');
        const aNote = S.clamp(pIn, 0, 1) * S.clamp(pOut, 0, 1);
        if (aNote > 0.01) {
          S.g({ x: cx - 135, y: cy + 96, scale: S.mix(0.85, 1, S.clamp(pIn, 0, 1)), a: aNote }, () => {
            S.note(0, 0, 'no shadow', { size: 46, c: 'ink', anchor: 'middle', to: [122, -82] });
          });
        }
      }

      // 2.6+: right readout (live focus from 9.4 to 12)
      const pRead = S.tw(t, 2.6, 3.1, 'out');
      const pFocus = S.tw(t, 9.4, 9.9, 'out');
      if (pRead > 0.01) {
        S.math(1570, 400, '\\cos\\theta', {
          size: 84, anchor: 'middle', c: 'ink', a: pRead, live: pFocus, id: 'read-math',
        });
        S.num(1570, 600, cos, {
          dec: 2, sign: true, size: 170, c: signCol, hl: true, a: pRead, live: pFocus, id: 'read-num',
        });
      }
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
