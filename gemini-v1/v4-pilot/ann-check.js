// Annotation check for the V4 pilot pages. Reads the tags the page kit writes:
//   text[data-k=text|hero]   every label / number (ink box from font metrics, rotation included)
//   g[data-k=line]           every pen stroke, with its centre line in data-pts
//   path[data-k=area|shadow|patch]  fills, hatches, plate shadows, the hero dot patch
// Errors: text touching text, a stroke, a fill or a shadow (hero over its own patch is allowed),
// or text outside the inner frame. Warnings: an arrow running through a fill.
// All geometry is mapped into the SVG's own 1920x1080 user space (svg.getScreenCTM().inverse()),
// never raw viewport pixels, so a stacked figure that is scrolled or scaled off screen is not
// falsely reported as leaving the frame.
(function () {
  'use strict';
  const PAD = 5, FRAME = [60, 60, 1860, 1020];
  function tf(m, x, y) { return [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]; }
  function inPoly(p, q) {
    let sgn = 0;
    for (let i = 0; i < q.length; i++) {
      const a = q[i], b = q[(i + 1) % q.length], c = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
      if (c !== 0) { if (sgn === 0) sgn = Math.sign(c); else if (Math.sign(c) !== sgn) return false; }
    }
    return true;
  }
  function grid(q, n) {
    const out = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const u = i / n, v = j / n, top = [q[0][0] + (q[1][0] - q[0][0]) * u, q[0][1] + (q[1][1] - q[0][1]) * u], bot = [q[3][0] + (q[2][0] - q[3][0]) * u, q[3][1] + (q[2][1] - q[3][1]) * u];
      out.push([top[0] + (bot[0] - top[0]) * v, top[1] + (bot[1] - top[1]) * v]);
    }
    return out;
  }
  function bb(pts) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; pts.forEach((p) => { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }); return { x0, y0, x1, y1 }; }
  const hit = (a, b) => a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1;
  const short = (s) => (s.length > 18 ? s.slice(0, 18) + '…' : s);

  window.__annCheck = function () {
    const svg = document.getElementById('fg'), errors = [], warnings = [];
    const svgM = svg.getScreenCTM(), U = svgM ? svgM.inverse() : new DOMMatrix();
    // element -> SVG user space (stage coords), independent of scroll position and CSS scale
    const toU = (el) => { const m = el.getScreenCTM(); return m ? U.multiply(m) : new DOMMatrix(); };
    // a viewport rect (getBoundingClientRect) -> SVG user-space box
    const rectU = (r) => bb([[r.left, r.top], [r.right, r.top], [r.right, r.bottom], [r.left, r.bottom]].map((p) => tf(U, p[0], p[1])));
    const texts = [...svg.querySelectorAll('text[data-k]')].map((el) => {
      const sz = +el.getAttribute('font-size'), x = +el.getAttribute('x'), y = +el.getAttribute('y'), w = el.getComputedTextLength();
      const an = el.getAttribute('text-anchor'), x0 = an === 'middle' ? x - w / 2 : an === 'end' ? x - w : x, s = el.textContent;
      const asc = sz * (el.dataset.font === 'hand' ? 0.76 : 0.72), desc = /[gjpqyµ,]/.test(s) ? sz * 0.24 : sz * 0.03;
      const m = toU(el);
      const Q = (pd) => [[x0 - pd, y - asc - pd], [x0 + w + pd, y - asc - pd], [x0 + w + pd, y + desc + pd], [x0 - pd, y + desc + pd]].map((p) => tf(m, p[0], p[1]));
      const quad = Q(PAD);
      return { el, s, kind: el.dataset.k, quad, quadA: Q(2), box: bb(quad) };
    });
    const lines = [...svg.querySelectorAll('g[data-k=line]')].map((g) => {
      const m = toU(g), raw = g.dataset.pts.split(' ').map((t) => t.split(',').map(Number));
      if (g.dataset.closed) raw.push(raw[0]);
      const pts = [];
      for (let i = 0; i < raw.length - 1; i++) {
        const a = raw[i], b = raw[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3));
        for (let k = 0; k < n; k++) pts.push(tf(m, a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n));
      }
      pts.push(tf(m, raw[raw.length - 1][0], raw[raw.length - 1][1]));
      return { n: g.dataset.n, pts, box: bb(pts) };
    });
    const areas = [...svg.querySelectorAll('path[data-k=area],path[data-k=shadow],path[data-k=patch]')].map((el) => {
      const r = rectU(el.getBoundingClientRect());
      // a shadow only counts where it shows: inside the offset shape, outside the shape that casts it
      const hole = el.dataset.k === 'shadow' ? el.nextElementSibling : null;
      return { el, hole: hole && hole.dataset.k === 'hole' ? hole : null, k: el.dataset.k, n: el.dataset.n, inv: toU(el).inverse(), box: r };
    });
    const inArea = (a, p) => {
      const l = tf(a.inv, p[0], p[1]), pt = new DOMPoint(l[0], l[1]);
      return a.el.isPointInFill(pt) && !(a.hole && a.hole.isPointInFill(pt));
    };

    texts.forEach((t, i) => {
      // text vs text
      for (let j = i + 1; j < texts.length; j++) {
        const u = texts[j];
        if (!hit(t.box, u.box)) continue;
        if (grid(t.quad, 6).some((p) => inPoly(p, u.quad)) || grid(u.quad, 6).some((p) => inPoly(p, t.quad))) errors.push(`text "${short(t.s)}" overlaps text "${short(u.s)}"`);
      }
      // text vs strokes
      lines.forEach((l) => {
        if (!hit(t.box, l.box)) return;
        const n = l.pts.filter((p) => inPoly(p, t.quad)).length;
        if (n) errors.push(`text "${short(t.s)}" touches ${l.n} (${n} pts)`);
      });
      // text vs fills / shadows / patch
      const g = grid(t.quadA, 8);
      areas.forEach((a) => {
        if (!hit(t.box, a.box)) return;
        if (a.k === 'patch' && t.kind === 'hero') return;
        const n = g.filter((p) => inArea(a, p)).length;
        if (n) errors.push(`text "${short(t.s)}" sits on ${a.n || a.k} (${n}/${g.length})`);
      });
      if (t.box.x0 < FRAME[0] || t.box.y0 < FRAME[1] || t.box.x1 > FRAME[2] || t.box.y1 > FRAME[3]) errors.push(`text "${short(t.s)}" leaves the frame`);
    });
    // arrows through fills (warning only: some arrows start inside the fill they come from)
    lines.filter((l) => l.n === 'arrow').forEach((l) => {
      const mid = l.pts.slice(Math.round(l.pts.length * 0.15), Math.round(l.pts.length * 0.85));
      areas.forEach((a) => {
        if (a.k === 'patch' || !hit(l.box, a.box)) return;
        const n = mid.filter((p) => inArea(a, p)).length;
        if (n > 2) warnings.push(`arrow near (${Math.round(l.pts[0][0])},${Math.round(l.pts[0][1])}) crosses ${a.n || a.k} (${n} pts)`);
      });
    });
    // flat digital bodies / un-penciled strokes: catch small shapes (nuclei, cells, pips, dots, particles)
    // drawn with flat fills or raw hairline strokes instead of crayon + soft 4B pencil (RisoPens.cell)
    const PAPER_HEX = new Set(['#f4ecdd', '#e7decb', '#f5f0e3', '#efe7d4', '#ecebe6', '#e6ece3', '#e5e9ee', '#fbf7ee', '#ffffff', '#fff', 'white']);
    if (window.Ink && window.Ink.tokens && window.Ink.tokens.palettes) {
      Object.values(window.Ink.tokens.palettes).forEach((p) => {
        if (p && p.paper) PAPER_HEX.add(String(p.paper).toLowerCase());
        if (p && p.paper2) PAPER_HEX.add(String(p.paper2).toLowerCase());
      });
    }
    const flatHits = [], flatCards = [], unpenciledHand = [];
    [...svg.querySelectorAll('text[data-font="hand"]')].forEach((el) => {
      if (el.getAttribute('data-pencilized') !== '1') unpenciledHand.push(short(el.textContent || ''));
    });
    [...svg.querySelectorAll('path, circle, ellipse, polygon, rect')].forEach((el) => {
      if (el.closest('defs, clipPath, pattern, mask, g[data-k="line"], g[data-pen], [data-riso]')) return;
      const dk = el.dataset.k;
      if (dk === 'area' || dk === 'shadow' || dk === 'patch' || dk === 'hole') return;
      const tag = el.tagName.toLowerCase();
      const fill = (el.getAttribute('fill') || '').trim().toLowerCase();
      const fop = parseFloat(el.getAttribute('fill-opacity') ?? el.getAttribute('opacity') ?? '1');
      const stroke = (el.getAttribute('stroke') || '').trim().toLowerCase();
      const sw = parseFloat(el.getAttribute('stroke-width') || '0');
      const sop = parseFloat(el.getAttribute('stroke-opacity') ?? '1');
      const dash = el.getAttribute('stroke-dasharray');
      const hasFill = Boolean(fill && fill !== 'none' && !fill.startsWith('url('));
      const hasStroke = Boolean(stroke && stroke !== 'none' && !stroke.startsWith('url('));
      const isPaper = PAPER_HEX.has(fill);
      const isStrokePaper = PAPER_HEX.has(stroke);
      const inClip = Boolean(el.closest('g[clip-path]'));
      const nextEl = el.nextElementSibling;
      const nextIsClip = Boolean(nextEl && nextEl.tagName.toLowerCase() === 'g' && nextEl.hasAttribute('clip-path'));
      if (tag === 'rect' && hasFill && isPaper && !inClip && fop >= 0.75) {
        const rb = rectU(el.getBoundingClientRect()), rw = rb.x1 - rb.x0, rh = rb.y1 - rb.y0;
        if (rw >= 60 && rh >= 24) flatCards.push(`rect(${Math.round(rw)}x${Math.round(rh)},fill=${fill})`);
      }
      if (tag === 'circle' && parseFloat(el.getAttribute('r') || '0') <= 1.5 && fop <= 0.55 && !hasStroke) return;
      if (hasFill && !isPaper && !inClip && !nextIsClip && (fop > 0.5 || hasStroke || tag !== 'path')) {
        flatHits.push(`${tag}(fill=${fill},op=${fop.toFixed(2)})`);
        return;
      }
      if (hasStroke && !inClip) {
        if (!hasFill && dash && sop <= 0.35) return;
        if (!hasFill && isStrokePaper && sw >= 8) return;
        if (!hasFill && sw <= 1.6 && sop <= 0.45) return;
        if (isPaper && sw <= 1.2 && sop <= 0.5) return;
        flatHits.push(`${tag}(stroke=${stroke},w=${sw},op=${sop.toFixed(2)})`);
      }
    });
    const stockBoxes = [...svg.querySelectorAll('[data-riso="stock"] rect')]
      .map((el) => rectU(el.getBoundingClientRect()))
      .filter((r) => r.x1 - r.x0 > 10 && r.y1 - r.y0 > 10);
    const hLines = lines.filter((l) => l.n !== 'frame' && l.pts.length >= 2 && (l.box.x1 - l.box.x0) >= 120 && (l.box.y1 - l.box.y0) <= 10);
    const vLines = lines.filter((l) => l.n !== 'frame' && l.pts.length >= 2 && (l.box.y1 - l.box.y0) >= 120 && (l.box.x1 - l.box.x0) <= 10);
    const ungroundedPlots = [], seenPlotCenters = [];
    hLines.forEach((hl) => {
      vLines.forEach((vl) => {
        const meets = vl.box.x0 >= hl.box.x0 - 28 && vl.box.x1 <= hl.box.x1 + 28
          && hl.box.y0 >= vl.box.y0 - 28 && hl.box.y1 <= vl.box.y1 + 28;
        if (!meets) return;
        const R = {
          x0: Math.min(hl.box.x0, vl.box.x0),
          y0: Math.min(hl.box.y0, vl.box.y0),
          x1: Math.max(hl.box.x1, vl.box.x1),
          y1: Math.max(hl.box.y1, vl.box.y1),
        };
        const areaR = Math.max(1, (R.x1 - R.x0) * (R.y1 - R.y0));
        const covered = stockBoxes.some((sb) => {
          const ovW = Math.max(0, Math.min(R.x1, sb.x1) - Math.max(R.x0, sb.x0));
          const ovH = Math.max(0, Math.min(R.y1, sb.y1) - Math.max(R.y0, sb.y0));
          return ovW * ovH >= 0.5 * areaR;
        });
        if (covered) return;
        const cx = (R.x0 + R.x1) / 2, cy = (R.y0 + R.y1) / 2;
        if (seenPlotCenters.some(([px, py]) => Math.hypot(px - cx, py - cy) <= 60)) return;
        seenPlotCenters.push([cx, cy]);
        ungroundedPlots.push(`plot(${Math.round(R.x0)},${Math.round(R.y0)},${Math.round(R.x1 - R.x0)}x${Math.round(R.y1 - R.y0)})`);
      });
    });
    if (flatHits.length) {
      errors.push(`flat digital body (${flatHits.length} total, e.g. ${flatHits.slice(0, 3).join('; ')}) — use RisoPens.cell() crayon + soft 4B pencil`);
    }
    if (flatCards.length) {
      errors.push(`flat white/paper plot card (${flatCards.length} total, e.g. ${flatCards.slice(0, 3).join('; ')}) — use shadowBox() + RisoPens.plotFill() Soft Pastel stock + edges()`);
    }
    if (ungroundedPlots.length) {
      errors.push(`ungrounded plot (${ungroundedPlots.length} total, e.g. ${ungroundedPlots.slice(0, 3).join('; ')}) — every plot/figure box MUST use shadowBox() + RisoPens.plotFill() Soft Pastel stock + edges()`);
    }
    if (unpenciledHand.length) {
      errors.push(`unpenciled hand note (${unpenciledHand.length} total, e.g. ${unpenciledHand.slice(0, 3).join('; ')}) — call RisoPens.pencilizeHandText() inside window.__ink.ready`);
    }
    return {
      texts: texts.length,
      lines: lines.length,
      areas: areas.length,
      flatBodies: flatHits.length,
      flatCards: flatCards.length,
      unpenciledHand: unpenciledHand.length,
      ungroundedPlots: ungroundedPlots.length,
      errors: [...new Set(errors)],
      warnings: [...new Set(warnings)],
    };
  };
})();
