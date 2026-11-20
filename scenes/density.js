(function (global) {
  'use strict';

  // Brief: briefs/05-density.md. Driver: c, the absorber in the cuvette (= optical density).
  const Ink = global.Ink;

  const CY = 540;
  const CUV = { x0: 720, x1: 1200, y0: 280, y1: 780, wall: 14 };
  const LIQ0 = CUV.x0 + CUV.wall, LIQ1 = CUV.x1 - CUV.wall, PATH = LIQ1 - LIQ0; // the light path in the liquid
  const LAMP_X = 210, X_EMIT = 340;
  const GAUGE_X = 1660, GAUGE = 280, X_DET = GAUGE_X - GAUGE / 2;
  const OUT_X = (CUV.x1 + X_DET) / 2; // centre of the outgoing beam
  const RATE = 14, SPEED = 520, T_ON = 1.5; // photons per second, px/s, lamp on

  // The driver: absorber amount (OD) over time.
  const cAt = (S, t) => S.key(t, [[4.0, 0.05], [9.0, 1.0, 'io'], [10.0, 1.0], [13.5, 2.0, 'io']]);
  const pct = (T) => (T * 100 < 9.95 ? (T * 100).toFixed(1) : Math.round(T * 100)) + '%';

  // Photon i: emitted at T_ON + i / RATE, lane and survival number seeded by i. Its absorption
  // depth inside the liquid is -log10(u) / c * PATH with c read when it enters: the stream thins
  // out exponentially by itself (Beer-Lambert), nothing else fakes it.
  function photon(S, t, i) {
    const ti = T_ON + i / RATE;
    const x = X_EMIT + (t - ti) * SPEED;
    const y = CY + (S.rnd('ph' + i + ':lane') - 0.5) * 120;
    const u = 1e-4 + 0.9998 * S.rnd('ph' + i + ':u');
    const d = (-Math.log10(u) / cAt(S, ti + (LIQ0 - X_EMIT) / SPEED)) * PATH;
    const xEnd = d < PATH ? LIQ0 + d : X_DET;
    if (x < xEnd) {
      S.line(Math.max(X_EMIT, x - 38), y, x - 10, y, { c: 'c1', w: 5, a: 0.5, wobble: 0.3, id: 'pht-' + i });
      S.dot(x, y, 12, { c: 'c1', fill: 'solid' });
    } else if (d < PATH) {
      const p = (x - xEnd) / SPEED / 0.25; // absorbed: a small ring for 0.25 s
      if (p < 1) S.circle(xEnd, y, S.mix(12, 36, 1 - Math.pow(1 - p, 3)), { c: 'c1', w: S.mix(4.5, 2, p), a: 1 - p, overshoot: 0, wobble: 0.5, id: 'phr-' + i });
    }
  }

  // Faint beam band behind the photons: 120 tall going in, thinning as 10^(-c x) inside,
  // 120 * T going out.
  function beam(S, t, c, T) {
    const front = X_EMIT + (t - T_ON) * SPEED;
    const band = { c: 'c1', fc: 'c1', fill: 'tone1', w: 0, off: false };
    if (Math.min(LIQ0, front) - X_EMIT > 2) S.rect(X_EMIT, CY - 60, Math.min(LIQ0, front) - X_EMIT, 120, { ...band, a: 0.85, wobble: 0.5, id: 'beam-in' });
    const mid = Math.min(LIQ1, front) - LIQ0;
    if (mid > 2) {
      const top = [], bot = [];
      for (let k = 0; k <= 14; k++) {
        const px = LIQ0 + (mid * k) / 14;
        const half = Math.max(2, 60 * Math.pow(10, (-c * (px - LIQ0)) / PATH));
        top.push([px, CY - half]);
        bot.unshift([px, CY + half]);
      }
      S.poly([...top, ...bot], { ...band, a: 0.65, wobble: 0, id: 'beam-mid' });
    }
    const out = Math.min(X_DET, front) - LIQ1;
    if (out > 2) {
      const h = Math.max(4, 120 * T);
      S.rect(LIQ1, CY - h / 2, out, h, { ...band, a: 0.85, wobble: h < 16 ? 0 : 0.4, id: 'beam-out' });
    }
  }

  // A hand note that pops in (back ease) and points at the percent.
  function note(S, t, t0, t1, str) {
    const a = S.clamp(S.tw(t, t0, t0 + 0.3, 'back'), 0, 1) * (t1 ? 1 - S.tw(t, t1 - 0.25, t1, 'in') : 1);
    if (a <= 0.01) return;
    S.g({ x: OUT_X + 190, y: 800, scale: S.mix(0.85, 1, a), a }, () => {
      S.note(0, 0, str, { size: 52, c: 'ink', to: [-130, -88] });
    });
  }

  Ink.scene({
    id: 'density',
    dur: 16,
    seed: 11,
    layout: 'split',
    title: null,
    draw(S, t) {
      const c = cAt(S, t);
      const T = Math.pow(10, -c); // transmitted fraction

      if (t > T_ON) beam(S, t, c, T);

      // Cuvette: liquid tone steps with c; particle count 30 c (the first two pop in early).
      S.part('cuvette', (CUV.x0 + CUV.x1) / 2, (CUV.y0 + CUV.y1) / 2, 0, {
        w: CUV.x1 - CUV.x0, h: CUV.y1 - CUV.y0, wall: CUV.wall, level: 0.88,
        c: 'c2', tone: c < 0.3 ? 'tone1' : c < 0.8 ? 'tone2' : c < 1.5 ? 'tone3' : 'tone4',
        n: 30 * c * S.tw(t, 0.95, 1.5, 'lin'), pr: 9, seed: 1105, wave: t * 0.8,
        draw: S.tw(t, 0.25, 1.25, 'io'),
      });

      // Photon stream: only photons emitted in the last 2.6 s can still be on stage.
      if (t >= T_ON) {
        const iMax = Math.floor((t - T_ON) * RATE);
        for (let i = Math.max(0, Math.floor((t - T_ON - 2.6) * RATE)); i <= iMax; i++) photon(S, t, i);
      }

      S.part('lamp', LAMP_X, CY, 260, { on: S.enter(t, T_ON, 0.35), c: 'c1', draw: S.tw(t, 0, 0.9, 'io') });
      S.part('gauge', GAUGE_X, CY, GAUGE, { v: T * S.enter(t, 3.65), c: 'c2', draw: S.tw(t, 0.55, 1.45, 'io') });

      // Labels: I0 over the incoming beam, I and the live percent at the outgoing beam.
      const aIn = S.enter(t, 1.85, 0.45);
      if (aIn > 0.01) S.math(540, 420, '\\ca{I_0}', { size: 72, a: aIn, id: 'lbl-i0' });
      const aOut = S.enter(t, 3.25, 0.45);
      if (aOut > 0.01) {
        S.math(OUT_X, 420, '\\ca{I}', { size: 72, a: aOut, id: 'lbl-i' });
        S.label(OUT_X, 670, pct(T), { font: 'num', size: 72, c: 'c1', preserveCase: true, a: aOut });
      }

      // OD readout, bottom centre.
      const aOd = S.enter(t, 3.0, 0.55);
      if (aOd > 0.01) {
        S.math(925, 905, '\\mathrm{OD}=', { size: 84, anchor: 'end', a: aOd, id: 'lbl-od' });
        S.num(960, 905, c, { dec: 2, size: 130, c: 'c3', anchor: 'start', a: aOd, id: 'od-num' });
      }

      note(S, t, 9.02, 10.0, '10x dimmer');
      note(S, t, 13.1, 0, '100x dimmer');

      // The formula arrives top centre once both steps have been seen.
      const aF = S.enter(t, 13.5, 0.5);
      if (aF > 0.01) {
        S.g({ x: 960, y: 168, scale: S.mix(0.92, 1, aF), a: aF }, () => {
          S.math(0, 0, '\\mathrm{OD}=\\log_{10}\\dfrac{\\ca{I_0}}{\\ca{I}}', { size: 84, id: 'lbl-formula' });
        });
      }
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
