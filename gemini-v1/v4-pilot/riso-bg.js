// V4 pilot (page-local, not loaded by any other scene): replaces the plate look on this page only, with
// background options that keep the dot screen across the whole page and soften it under figures.
//   ?bg=knockout  current V3 (scene paints the opaque paper plate; dots only at the edges)
//   ?bg=fade-m / fade-h   dots shrink under figures (medium / high)
//   ?bg=haze-m / haze-h   dots go out of focus under figures (medium / high blur)
//   ?bg=wash              dots fade under figures and a soft riso tint band sits there instead
// Figure boxes come from window.__figBoxes, which the scene's draw sets during the engine's probe
// (the probe runs before the background is painted).
(function () {
  'use strict';
  const base = Ink.look('plate');
  const P = new URLSearchParams(window.location.search);
  const MODE = P.get('bg') || 'haze-m';

  function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  // Same tooth as the engine's paintPaperAndGrain.
  function paper(ctx, pal, rnd) {
    ctx.save();
    ctx.fillStyle = pal.paper;
    ctx.fillRect(0, 0, 1920, 1080);
    ctx.fillStyle = rgba(pal.paper2, pal.dark ? 0.22 : 0.34);
    for (let i = 0; i < 9500; i++) { const s = 1 + rnd() * 1.4; ctx.fillRect(rnd() * 1920, rnd() * 1080, s, s); }
    ctx.fillStyle = rgba(pal.ink, pal.dark ? 0.028 : 0.026);
    for (let i = 0; i < 4500; i++) { const s = 1 + rnd() * 1.1; ctx.fillRect(rnd() * 1920, rnd() * 1080, s, s); }
    ctx.restore();
  }

  function smooth(e0, e1, x) {
    const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  }

  // 0 = open page, 1 = deep under a figure. Rounded-box distance with a wide soft edge.
  function weightFn(boxes, pad, feather) {
    return function (x, y) {
      let w = 0;
      for (const b of boxes) {
        const hw = b.w / 2 + pad, hh = b.h / 2 + pad, r = 40;
        const qx = Math.abs(x - (b.x + b.w / 2)) - hw + r;
        const qy = Math.abs(y - (b.y + b.h / 2)) - hh + r;
        const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
        w = Math.max(w, 1 - smooth(-feather * 0.5, feather, d));
      }
      return w;
    };
  }

  // Dot centres of the plate screen (pitch 14, 18 deg), same lattice as the engine.
  function dots(ph) {
    const out = [];
    const x0 = 50 - ph, y0 = 50 - ph * 0.6, x1 = 1870 - ph, y1 = 1030 - ph * 0.6, pitch = 14;
    const rad = 18 * Math.PI / 180, ca = Math.cos(rad), sa = Math.sin(rad);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    let mu = Infinity, Mu = -Infinity, mv = Infinity, Mv = -Infinity;
    for (const [dx, dy] of [[x0 - cx, y0 - cy], [x1 - cx, y0 - cy], [x0 - cx, y1 - cy], [x1 - cx, y1 - cy]]) {
      const u = dx * ca + dy * sa, v = -dx * sa + dy * ca;
      mu = Math.min(mu, u); Mu = Math.max(Mu, u); mv = Math.min(mv, v); Mv = Math.max(Mv, v);
    }
    for (let u = Math.floor(mu / pitch) * pitch; u <= Mu + pitch; u += pitch) {
      for (let v = Math.floor(mv / pitch) * pitch; v <= Mv + pitch; v += pitch) {
        const px = cx + u * ca - v * sa, py = cy + u * sa + v * ca;
        if (px < x0 - 10 || px > x1 + 10 || py < y0 - 10 || py > y1 + 10) continue;
        out.push([px, py]);
      }
    }
    return out;
  }

  // Draw dots grouped into alpha buckets (one fill per bucket).
  function drawBuckets(ctx, color, pts, alphaOf, radiusOf) {
    const B = 10, groups = Array.from({ length: B + 1 }, () => []);
    for (const p of pts) {
      const a = alphaOf(p);
      if (a <= 0.004) continue;
      groups[Math.round(a * B)].push(p);
    }
    groups.forEach((g, k) => {
      if (!g.length || k === 0) return;
      ctx.fillStyle = rgba(color, k / B);
      ctx.beginPath();
      for (const p of g) {
        const r = radiusOf(p);
        if (r <= 0.35) continue;
        ctx.moveTo(p[0] + r, p[1]);
        ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
      }
      ctx.fill();
    });
  }

  const look = Object.assign({}, base, {
    id: 'plate', // page-local replacement of the plate look (same id keeps grain seed and camera clip)
    // Ask the engine to probe the settled frame before painting, so every figure has registered its box.
    usesInkBox: true,
    bg(ctx, pal, rnd, opts) {
      paper(ctx, pal, rnd);
      const ph = rnd('platePhase') * 14;
      // ?screen=strong: the optical-density target's denser plate (bigger, darker dots).
      const strong = P.get('screen') === 'strong';
      const A = pal.dark ? 0.15 : (strong ? 0.36 : 0.24);
      const R = strong ? 2.4 : 1.8;
      const pts = dots(ph);
      const boxes = (window.__figBoxes || (opts && opts.inkBox ? [opts.inkBox] : [])).slice();
      const W = weightFn(boxes, 18, 70);
      const wOf = new Map(pts.map((p) => [p, W(p[0], p[1])]));

      if (MODE === 'knockout' || !boxes.length) {
        drawBuckets(ctx, pal.c1, pts, () => A, () => R);
        return;
      }
      if (MODE === 'fade-m' || MODE === 'fade-h') {
        const s = MODE === 'fade-m' ? 0.5 : 0.82;
        drawBuckets(ctx, pal.c1, pts, (p) => A * (1 - 0.35 * s * wOf.get(p)), (p) => R * (1 - s * wOf.get(p)));
        return;
      }
      if (MODE === 'haze-m' || MODE === 'haze-h') {
        // Sharp dots away from figures; under figures the same dots are drawn out of focus.
        const s = MODE === 'haze-m' ? 0.6 : 1;
        const blur = MODE === 'haze-m' ? 2.6 : 5.5;
        drawBuckets(ctx, pal.c1, pts, (p) => A * (1 - s * wOf.get(p)), () => R);
        const off = document.createElement('canvas');
        off.width = 1920; off.height = 1080;
        const o = off.getContext('2d');
        // Blurred dots get a little more ink so the haze keeps the plate's warmth.
        const ink = MODE === 'haze-m' ? 1.2 : 2.4;
        drawBuckets(o, pal.c1, pts, (p) => Math.min(1, A * ink * wOf.get(p)), () => R * 1.3);
        ctx.save();
        ctx.filter = `blur(${blur}px)`;
        ctx.drawImage(off, 0, 0);
        ctx.restore();
        return;
      }
      if (MODE === 'wash') {
        // ?plotbg= what sits behind the plots inside the wash band:
        //   plain (wash only) | fine (the screen continues, smaller) | grid (hand-ruled graph paper)
        //   grain (light crayon tint) | panel (misregistered flat tint + fine screen)
        const PB = P.get('plotbg') || 'plain';

        const plotBoxes = (window.__plotBoxes || boxes).slice();
        const WP = weightFn(plotBoxes, 18, 70);
        if (PB === 'fine' || PB === 'panel') {
          const wp = new Map(pts.map((p) => [p, WP(p[0], p[1])]));
          drawBuckets(ctx, pal.c1, pts, (p) => A * (1 - 0.9 * Math.max(0, wOf.get(p) - wp.get(p)) - 0.25 * wp.get(p)), (p) => R * (1 - 0.42 * wp.get(p)));
        } else {
          drawBuckets(ctx, pal.c1, pts, (p) => A * (1 - 0.9 * wOf.get(p)), () => R);
        }
        if (PB === 'panel') {
          ctx.save();
          ctx.fillStyle = rgba(pal.c1, 0.11);
          for (const b of plotBoxes) { ctx.beginPath(); ctx.roundRect(b.x - 10, b.y - 10, b.w + 20, b.h + 20, 14); ctx.fill(); }
          ctx.restore();
        }
        if (PB === 'grid') {
          const g = 22, lr = rnd;
          ctx.save();
          ctx.strokeStyle = pal.c2; ctx.lineCap = 'round'; ctx.lineWidth = 1.3;
          for (const b of plotBoxes) {
            const x0 = b.x - 14, y0 = b.y - 14, x1 = b.x + b.w + 14, y1 = b.y + b.h + 14;
            let i = 0;
            for (let x = Math.ceil(x0 / g) * g; x < x1; x += g, i++) segs(x, y0, x, y1, (Math.round(x / g) % 5 === 0) ? 0.30 : 0.15);
            for (let y = Math.ceil(y0 / g) * g; y < y1; y += g) segs(x0, y, x1, y, (Math.round(y / g) % 5 === 0) ? 0.30 : 0.15);
          }
          // A ruled line with pencil breaks; it fades out at the band edge.
          function segs(ax, ay, bx, by, a) {
            const L = Math.hypot(bx - ax, by - ay);
            let s = 0;
            while (s < L) {
              const d = 20 + lr() * 70, e = Math.min(L, s + d), m = (s + e) / 2;
              const px = ax + (bx - ax) * m / L, py = ay + (by - ay) * m / L, w = WP(px, py);
              if (w > 0.05) {
                ctx.globalAlpha = a * Math.min(1, w * 1.4);
                ctx.beginPath();
                ctx.moveTo(ax + (bx - ax) * s / L + (lr() - 0.5) * 0.6, ay + (by - ay) * s / L + (lr() - 0.5) * 0.6);
                ctx.lineTo(ax + (bx - ax) * e / L, ay + (by - ay) * e / L);
                ctx.stroke();
              }
              s = e + 0.8 + lr() * 1.8;
            }
          }
          ctx.restore();
        }
        if (PB === 'grain') {
          ctx.save();
          ctx.lineCap = 'round';
          for (const b of plotBoxes) {
            const n = Math.round(b.w * b.h / 55);
            for (let i = 0; i < n; i++) {
              const x = b.x - 20 + rnd() * (b.w + 40), y = b.y - 20 + rnd() * (b.h + 40), w = WP(x, y);
              if (w < 0.05) continue;
              const ang = (-9 + (rnd() - 0.5) * 7) * Math.PI / 180, L = 12 + rnd() * 34;
              ctx.strokeStyle = rnd() < 0.7 ? pal.c1 : pal.paper2;
              ctx.globalAlpha = (0.05 + rnd() * 0.10) * w;
              ctx.lineWidth = 1.2 + rnd() * 1.4;
              ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(ang) * L, y + Math.sin(ang) * L); ctx.stroke();
            }
          }
          ctx.restore();
        }

        ctx.save();
        ctx.filter = 'blur(38px)';
        ctx.fillStyle = rgba(pal.c1, pal.dark ? 0.10 : 0.085);
        for (const b of boxes) {
          ctx.beginPath();
          ctx.roundRect(b.x - 30, b.y - 30, b.w + 60, b.h + 60, 90);
          ctx.fill();
        }
        ctx.restore();
        return;
      }
      drawBuckets(ctx, pal.c1, pts, () => A, () => R);
    },
  });
  Ink.look(look);
  window.__risoBgMode = MODE;
})();
