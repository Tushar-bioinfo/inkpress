(function (global) {
  'use strict';

  // Brief: briefs/02-excite.md. Driver: lv, the electron's level (0 = n=1, 1 = n=2).
  const Ink = global.Ink;

  const E = (n) => -13.6 / (n * n); // Bohr levels, eV
  const E1 = E(1), E2 = E(2), GAP = E2 - E1;
  const E_A = 6.0; // the photon that does NOT match the gap
  const fmtE = (v) => `${v.toFixed(1)}\\,\\mathrm{eV}`;

  const CX = 900, CY = 540, R1 = 165, R2 = 345;
  const LAMP_X = 190;
  const W1 = 315, W2 = W1 / 8; // deg/s on n=1 and n=2 (Bohr: period grows as n^3)
  const T_ABS = 6.4, T_EMIT = 9.8;
  const LAM_B = 58, LAM_A = LAM_B * (GAP / E_A); // wavelength ~ 1 / energy
  const PH_LEN = 230, PH_AMP = 34, PH_HALF = PH_LEN / 2;
  const LAD_X = 1610, Y_N1 = 680, Y_N2 = 410; // n=2 low enough that photon C's label stays clear
  // Energy readout under the ladder: its hero patch stays inside the safe area with 40 px spare.
  // It fades in in place (no slide), so the patch never leaves the safe area.
  const NUM_X = LAD_X - 55, NUM_Y = 815;

  // Electron angle (screen degrees, clockwise): a continuous piecewise integral of the
  // angular speed, at 180 deg (left of the nucleus) exactly when photon B arrives.
  function angleAt(t) {
    if (t <= T_ABS) return 180 + W1 * (t - T_ABS);
    if (t <= T_EMIT) return 180 + W2 * (t - T_ABS);
    return 180 + W2 * (T_EMIT - T_ABS) + W1 * (t - T_EMIT);
  }
  const TH_EMIT = angleAt(T_EMIT); // 313.9 deg: up-right, away from ladder and readout

  // A photon flying along y = CY with its energy label riding above it.
  function photonAcross(S, x, a, c, lambda, energy, id) {
    S.part('photon', x, CY, 0, { len: PH_LEN, amp: PH_AMP, lambda, c, a, phase: (Math.PI * (x - 400)) / lambda });
    const la = a * (1 - S.tw(x, 1640, 1720, 'in'));
    if (la > 0.005) S.math(x, CY - 100, fmtE(energy), { size: 60, c, a: la, id });
  }

  Ink.scene({
    id: 'excite',
    dur: 14,
    seed: 11,
    layout: 'solo',
    title: null,
    draw(S, t) {
      // The driver and everything computed from it.
      const lv = S.key(t, [[T_ABS, 0], [6.7, 1, 'out'], [T_EMIT, 1], [10.1, 0, 'io']]);
      const er = S.key(t, [[T_ABS, R1], [6.7, R2, 'back'], [T_EMIT, R2], [10.1, R1, 'io']]);
      const energy = S.mix(E1, E2, lv);
      const elive = t >= T_ABS && t <= 7.4 ? S.enter(t, T_ABS, 0.12) * (1 - S.tw(t, 7.22, 7.4, 'in')) : 0;

      // Atom: nucleus, ground orbit (solid), outer orbit (dashed); electron with its trail.
      S.part('atom', CX, CY, 0, {
        orbits: [R1, R2], er, ea: angleAt(t), nr: 46, r: 24, ow: 'mark',
        trail: S.mix(W1, W2, lv) * 0.2, spin: 1, c: 'c1', cn: 'c2',
        draw: S.tw(t, 0, 1.2, 'io'), elive,
      });

      // Lamp: slides in, a weak c4 flash for photon A, a bright c3 flash for photon B.
      if (t > 1.2 && t < 7.6) {
        const x = S.key(t, [[1.2, -150], [1.8, LAMP_X, 'out'], [7.0, LAMP_X], [7.6, -150, 'in']]);
        const on = Math.max(0.58 * S.pulse(t, 1.95, 2.55), S.pulse(t, 4.2, 4.85));
        S.part('lamp', x, CY, 260, { on, c: t < 4.15 ? 'c4' : 'c3', a: S.enter(t, 1.2, 0.2) * (1 - S.tw(t, 7.35, 7.6, 'in')) });
      }

      // Photon A (6.0 eV) crosses the whole stage: nothing reacts.
      if (t >= 2.0 && t < 3.8) {
        const x = S.mix(400, 2100, S.tw(t, 2.0, 3.8, 'lin'));
        photonAcross(S, x, S.enter(t, 2.0, 0.12), 'c4', LAM_A, E_A, 'lbl-a');
      }

      // Photon B (the gap energy) flies into the electron, which waits at 180 deg.
      if (t >= 4.6 && t < T_ABS) {
        const xHit = CX - R1 - 24 - PH_HALF;
        photonAcross(S, S.mix(400, xHit, S.tw(t, 4.6, T_ABS, 'lin')), S.enter(t, 4.6, 0.14), 'c3', LAM_B, GAP, 'lbl-b');
      }

      // Absorption flash where photon B vanished.
      if (t >= T_ABS && t < 6.8) {
        S.dim(false, () => S.circle(CX - R1, CY, S.mix(24, 120, S.tw(t, T_ABS, 6.8, 'out')), {
          c: 'c3', w: 'hero', a: 1 - S.tw(t, T_ABS, 6.8, 'lin'), overshoot: 0, id: 'absorb-ring',
        }));
      }

      // Photon C (the gap energy again) leaves radially from where the electron fell.
      if (t >= 9.9 && t < 11.7) {
        const ux = Math.cos((TH_EMIT * Math.PI) / 180), uy = Math.sin((TH_EMIT * Math.PI) / 180);
        const s = S.mix(0, 760, S.tw(t, 9.9, 11.7, 'lin'));
        const px = CX + R2 * ux + ux * s, py = CY + R2 * uy + uy * s;
        // Fades out near the frame (an off-stage photon would also stretch the ink box).
        const a = S.enter(t, 9.9, 0.15) * S.clamp((py - 60) / 80, 0, 1);
        if (a > 0.005) S.g({ x: px, y: py, rot: TH_EMIT }, () => {
          S.part('photon', 0, 0, 0, { len: PH_LEN, amp: PH_AMP, lambda: LAM_B, c: 'c3', a, phase: (Math.PI * s) / LAM_B, draw: S.tw(t, 9.9, 10.2, 'out') });
        });
        // Label on the lower-right side (the upper side is the frame edge); it fades in once clear
        // of the ladder's n=2 label and fades out before the margin.
        const lx = px - uy * 95, ly = py + ux * 95;
        const la = a * S.clamp((s - 60) / 60, 0, 1) * S.clamp((ly - 110) / 40, 0, 1);
        if (la > 0.005) S.math(lx, ly, fmtE(GAP), { size: 60, c: 'c3', a: la, id: 'lbl-c' });
      }

      // Ladder and live readout: they enter when the jump is about to happen.
      if (t >= 5.6) {
        const p = S.enter(t, 5.6, 0.6);
        const a = S.enter(t, 5.6, 0.3);
        S.part('ladder', LAD_X + (1 - p) * 160, 0, 0, {
          levels: [{ y: Y_N1, math: 'n=1' }, { y: Y_N2, math: 'n=2' }],
          at: lv, c: 'c1', w: 220, size: 64, a,
        });
        S.num(NUM_X, NUM_Y, energy, { dec: 1, unit: 'eV', size: 130, c: 'c1', a, id: 'read-energy' });
      }
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
