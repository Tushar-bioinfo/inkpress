// Rung 3 example: a DNA ladder that unzips. One box, pens only; the pattern owns time, layout and the hero number.
Ink.slot('helix', {
  params: { open: { min: 0, max: 1, default: 0, dec: 2 } },
  schema: { type: 'object', req: { pairs: { type: 'number', min: 4, max: 12, int: true } } },
  compute(data, params) {
    const free = Math.round(data.pairs * params.open);
    return { nums: { free: { value: free, dec: 0, unit: '', shown: true } }, readout: 'free', readoutLabel: 'n', steps: [], broken: false, items: [] };
  },
  draw(S, box, fig, state) {
    const n = state.data.pairs, free = state.computed.nums.free.value;
    const cx = box.x + box.w / 2, top = box.y + 60, gap = (box.h - 120) / (n - 1), half = Math.min(box.w * 0.16, 200);
    const pts = (side) => Array.from({ length: n }, (_, i) => {
      const spread = i < free ? 1 + (free - i) * 0.6 / n * 3 : 1;
      return [cx + side * half * spread, top + i * gap];
    });
    const L = pts(-1), R = pts(1);
    S.path(L, { c: 'c1', w: 'hero' });
    S.path(R, { c: 'c2', w: 'hero' });
    for (let i = 0; i < n; i++) {
      if (i < free) {
        S.line(L[i][0], L[i][1], L[i][0] + half * 0.5, L[i][1], { c: 'c1', w: 'mark' });
        S.line(R[i][0], R[i][1], R[i][0] - half * 0.5, R[i][1], { c: 'c2', w: 'mark' });
      } else {
        S.line(L[i][0], L[i][1], R[i][0], R[i][1], { c: 'ink', w: 'mark' });
      }
    }
  },
});
