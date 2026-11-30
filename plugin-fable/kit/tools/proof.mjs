// Proof image: ONE png, 8 frames of the built mp4 tiled 4 x 2, each captioned "shot.beat what, m:ss.s".
// Frames are picked at 85 % of the biggest motions (nearly landed, so numbers read true): camera moves (eased over 1.2 s), set moves (`after` + `over`),
// reveals (fade 0.4 s / part dur 0.6 s), spread over the film (one per shot first), then shown in film order.
const FPS = 30, CAM = 1.2;
const pad2 = (n) => String(n).padStart(2, '0');
const clock = (s) => {
  const t = Math.round(Math.max(0, s) * 10);
  return `${Math.floor(t / 600)}:${((t % 600) / 10).toFixed(1).padStart(4, '0')}`;
};

/* P: picked shots (filmInfo shots), nf: frames per shot, start: first global frame per shot */
export function pickMoments(P, nf, start, n = 8) {
  const cand = [];
  P.forEach((s, j) => s.beats.forEach((b) => {
    const opts = [];
    if (b.cam) opts.push({ score: b.cam.wide ? 3 : 4, t: b.start + CAM * 0.85, what: b.cam.wide ? 'back' : 'cam' });
    for (const x of b.set || []) opts.push({ score: 3.5, t: b.start + (x.after || 0) + (x.as === 'step' ? 0.1 : Math.min(x.over, b.dur) * 0.85), what: 'set ' + x.key });
    if (b.show && b.show.length) opts.push({ score: 1 + 0.5 * b.show.length, t: b.start + 0.3, what: 'show ' + b.show[0] });
    if (!opts.length) return;
    opts.sort((a, c) => c.score - a.score);
    const o = opts[0];
    cand.push({ ...o, j, s, b, g: start[j] + Math.min(nf[j] - 1, Math.round(o.t * FPS)) });
  }));
  const picked = [], used = new Set();
  for (const pass of [0, 1]) for (const c of [...cand].sort((a, z) => z.score - a.score || a.g - z.g)) {
    if (picked.length >= n) break;
    if (picked.includes(c) || (pass === 0 && used.has(c.j))) continue;
    picked.push(c); used.add(c.j);
  }
  /* too few moves: fill with evenly spaced frames that are not next to a picked one */
  const NF = start[P.length - 1] + nf[P.length - 1];
  for (let q = 0; picked.length < n && q < 4 * n; q++) {
    const g = Math.min(NF - 1, Math.round(((q % n) + 0.5 + Math.floor(q / n) * 0.37) * NF / n) % NF);
    if (picked.some((c) => Math.abs(c.g - g) < 20)) continue;
    let j = 0; while (j + 1 < P.length && start[j + 1] <= g) j++;
    const t = (g - start[j]) / FPS, b = [...P[j].beats].reverse().find((x) => x.start <= t + 1e-6) || P[j].beats[0];
    picked.push({ j, s: P[j], b, g, what: 'hold' });
  }
  return picked.sort((a, z) => a.g - z.g).slice(0, n).map((c) => ({
    g: c.g, head: `${pad2(c.s.i + 1)}.${c.b.m + 1} ${c.what}`, time: clock(c.g / FPS),
  }));
}

export async function proofImage(pg, items, outPng, title, tiles) {
  return tiles(pg, items.map((it) => ({ png: it.png, head: it.head, tag: it.time })), outPng, title + ' · proof', { cols: 4, tw: 480 });
}
