(function (global) {
  'use strict';
  // Tour runtime: camera transform, timeline math, frame sequence, and layered overview <-> stop scenes.
  // No DOM access at load time: runs in both browser and Node VM.
  const Ink = (global.Ink = global.Ink || {});

  Ink.TOUR_TIMING = Object.freeze({
    holdIntro: 1.2,
    zoom: 0.9,
    fade: 0.4,
    holdStop: 1.0,
    holdFinal: 1.5,
    maxVideoDur: 90,
  });

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const mix = (a, b, p) => a + (b - a) * p;
  const easeIO = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

  // Camera transform on stage content layer so `partBox` grows toward stage centre over p in 0..1.
  Ink.tourCamera = function (partBox, p, opts) {
    const T = Ink.tokens && Ink.tokens.stage ? Ink.tokens.stage : { w: 1920, h: 1080 };
    const W = T.w, H = T.h;
    const SCX = W * 0.5, SCY = H * 0.5;
    const b = partBox && partBox.w > 0 && partBox.h > 0
      ? partBox
      : { x: SCX - 100, y: SCY - 100, w: 200, h: 200 };
    const pcx = b.x + b.w * 0.5;
    const pcy = b.y + b.h * 0.5;
    const rawScale = Math.min((W * 0.68) / Math.max(80, b.w), (H * 0.68) / Math.max(80, b.h));
    const sEnd = clamp(rawScale, 1.45, 3.2);
    const u = clamp(Number(p) || 0, 0, 1);
    const e = opts && opts.eased ? u : easeIO(u);
    const scale = 1 + (sEnd - 1) * e;
    const cx = pcx + (SCX - pcx) * e;
    const cy = pcy + (SCY - pcy) * e;
    const tx = cx - scale * pcx;
    const ty = cy - scale * pcy;
    const css = (Math.abs(scale - 1) < 1e-6 && Math.abs(tx) < 0.01 && Math.abs(ty) < 0.01)
      ? ''
      : `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${scale.toFixed(5)})`;
    return { scale, tx, ty, cx, cy, sEnd, css };
  };

  // Exact timeline piecewise table; total equals exact sum of every part's duration.
  Ink.tourTimeline = function ({ introDur = 0, stops = [] } = {}) {
    const TM = Ink.TOUR_TIMING;
    const segments = [];
    let t = 0;
    const push = (seg) => {
      const dur = Math.max(0, Number(seg.dur) || 0);
      const entry = { ...seg, t0: t, t1: t + dur, dur };
      segments.push(entry);
      t += dur;
      return entry;
    };

    const id = Math.max(0, Number(introDur) || 0);
    if (id > 0) push({ kind: 'intro', dur: id });
    const holdOv = push({ kind: 'overview-hold', dur: TM.holdIntro });

    const stopMarks = [];
    for (let k = 0; k < stops.length; k++) {
      const stopDur = Math.max(0.1, Number(stops[k].dur) || 0);
      const zi = push({ kind: 'zoom-in', stop: k, dur: TM.zoom });
      const sp = push({ kind: 'stop-play', stop: k, dur: stopDur });
      const sh = push({ kind: 'stop-hold', stop: k, dur: TM.holdStop });
      const zo = push({ kind: 'zoom-out', stop: k, dur: TM.zoom });
      stopMarks.push({
        stop: k,
        zoomInMid: zi.t0 + zi.dur * 0.45,
        stopStart: sp.t0,
        stopEnd: sh.t0 + sh.dur * 0.5,
        zoomOutMid: zo.t0 + zo.dur * 0.6,
      });
    }
    const fin = push({ kind: 'final-hold', dur: TM.holdFinal });

    return {
      dur: t,
      segments,
      marks: {
        overview: holdOv.t0 + holdOv.dur * 0.5,
        stops: stopMarks,
        final: fin.t0 + fin.dur * 0.5,
      },
    };
  };

  // Ordered static/section frames for slide, still, and page: 2 * stops.length + 2 frames.
  Ink.tourFrames = function (tourPayload) {
    const stops = (tourPayload && tourPayload.stops) || [];
    const frames = [{ index: 0, kind: 'overview', seen: [] }];
    for (let k = 0; k < stops.length; k++) {
      const s = stops[k];
      const seen = [];
      for (let j = 0; j < k; j++) seen.push(stops[j].partIndex);
      frames.push({
        index: frames.length,
        kind: 'focus',
        stopIndex: k,
        partIndex: s.partIndex,
        partName: s.partName,
        seen,
      });
      frames.push({
        index: frames.length,
        kind: 'stop',
        stopIndex: k,
        partIndex: s.partIndex,
        partName: s.partName,
        spec: s.spec,
      });
    }
    frames.push({
      index: frames.length,
      kind: 'final',
      seen: stops.map((s) => s.partIndex),
    });
    return frames;
  };

  function overviewLayout(fig) {
    const hasRead = Boolean(fig && fig.computed && fig.computed.readout);
    return hasRead ? 'hero+read' : (fig && fig.form && fig.form.stage === 'wide' ? 'wide' : 'solo');
  }

  function spotPos(part, stageW, ordered) {
    if (part && part.mark) return { x: part.mark.x, y: part.mark.y };
    const b = part && (part.liveBox || part.box);
    if (!b) return null;
    if (ordered && part && part.box) {
      const stageH = (Ink.tokens && Ink.tokens.stage && Ink.tokens.stage.h) || 1080;
      return { x: part.box.x + part.box.w * 0.5, y: Math.min(stageH - 80, part.box.y + part.box.h + 28) };
    }
    const right = b.x + b.w + 70 < (stageW || 1920) - 180;
    return { x: right ? b.x + b.w + 70 : b.x - 70, y: b.y + b.h * 0.5 };
  }

  // A seen stop beside a badge: a thick crayon check (V4: no flat disc behind it), c3 like the name-side tick.
  function drawSeenTick(S, mx, my, fs) {
    const R = fs * 0.72;
    const s = Math.max(14, Math.round(R * 0.62));
    const stageW = (Ink.tokens && Ink.tokens.stage && Ink.tokens.stage.w) || 1920;
    const rightX = mx + R + 10;
    const x0 = rightX + 2 * s <= stageW - 70 ? rightX : (mx - R - 10 - 2 * s);
    S.path([[x0, my + s * 0.06], [x0 + s * 0.7, my + s * 0.8], [x0 + 2 * s, my - s * 0.8]], {
      c: 'c3', w: Math.max(5.5, fs * 0.13), wobble: 0.25,
    });
  }

  function drawNameSeenTick(S, nb, stageW) {
    const sz = nb.size || 44;
    const h = sz * 0.68;
    const w = sz * 0.68;
    const gap = Math.max(10, sz * 0.24);
    const rightX = nb.x + nb.w + gap;
    const x0 = rightX + w <= (stageW || 1920) - 70 ? rightX : (nb.x - gap - w);
    const cy = nb.y + nb.h * 0.50;
    S.path(
      [[x0, cy + h * 0.06], [x0 + w * 0.34, cy + h * 0.46], [x0 + w, cy - h * 0.46]],
      { c: 'c3', w: Math.max(5.5, sz * 0.13), wobble: 0.25 },
    );
  }

  // The camera's next target (follow-one B language): a lit c3 wire runs from the last seen stop into the focused
  // one along the line between their bodies (on a flow figure: over the form's own arrow), a lit bead at its head,
  // and a crisp editorial corner strip ("1/2", "2/2") top-right with progress pips and wax underline.
  const ROUTE_GLOW = 0.55;
  function rrPts(x, y, w, h, r) {
    const q = Math.max(0.5, Math.min(r, w / 2, h / 2)), out = [];
    const arc = (cx, cy, a0) => { for (let k = 0; k <= 4; k++) { const t = (a0 + k * 22.5) * Math.PI / 180; out.push([cx + q * Math.cos(t), cy + q * Math.sin(t)]); } };
    arc(x + w - q, y + q, -90); arc(x + w - q, y + h - q, 0); arc(x + q, y + h - q, 90); arc(x + q, y + q, 180);
    return out;
  }
  function drawStepStrip(S, h, cur, total, fs) {
    if (typeof S.label !== 'function') return;
    const sz = Math.max(40, fs || 40);
    const y = h.y + 42, xR = h.x + h.w - 18;
    const txt = `${cur}/${total}`;
    const lb = S.label(xR, y, txt, {
      size: sz, font: 'num', c: 'c3', anchor: 'end', preserveCase: true, _kind: 'counter',
    });
    const textLeft = lb && Number.isFinite(lb.x) ? lb.x : (xR - txt.length * 0.58 * sz);
    const stripX = textLeft - 4;
    const stripW = Math.max(24, xR - textLeft + 8);
    const stripY = y + Math.round(sz * 0.66);
    if (typeof S.cell === 'function') {
      const run = () => S.cell(rrPts(stripX, stripY, stripW, 5, 2.5), { c: 'c3', fillAlpha: 0.85, lc: 'c3', w: 1, live: 0 });
      if (typeof S.g === 'function') S.g({ reg: false, live: 0 }, run); else run();
    } else if (typeof S.line === 'function') {
      S.line(stripX, stripY + 2, stripX + stripW, stripY + 2, { c: 'c3', w: 'mark' });
    }
  }
  function bodyBox(part, nb) {
    const b = part && part.box;
    if (!b) return null;
    if (!nb || nb.y + nb.h >= b.y + b.h - 24 || nb.y > b.y + 6) return b;
    const top = nb.y + nb.h + 6;
    return { x: b.x, y: top, w: b.w, h: b.y + b.h - top };
  }
  function edgeOut(b, from, to, pad) {
    // where the segment from -> to leaves box b (grown by pad)
    const x0 = b.x - pad, x1 = b.x + b.w + pad, y0 = b.y - pad, y1 = b.y + b.h + pad;
    const dx = to[0] - from[0], dy = to[1] - from[1];
    let t = 1;
    if (dx > 1e-9) t = Math.min(t, (x1 - from[0]) / dx); else if (dx < -1e-9) t = Math.min(t, (x0 - from[0]) / dx);
    if (dy > 1e-9) t = Math.min(t, (y1 - from[1]) / dy); else if (dy < -1e-9) t = Math.min(t, (y0 - from[1]) / dy);
    t = clamp(t, 0, 1);
    return [from[0] + dx * t, from[1] + dy * t];
  }
  function drawRoute(S, cfg, parts, marks, nameBoxes, focusIdx, stageW, ordered) {
    const seen = cfg.seenSet ? Array.from(cfg.seenSet) : [];
    const prevIdx = seen.length ? seen[seen.length - 1] : null;
    const nbOf = (i) => nameBoxes[i] || (parts[i] && parts[i].nameBox) || null;
    const bF = bodyBox(parts[focusIdx], nbOf(focusIdx));
    const bP = prevIdx != null && prevIdx !== focusIdx ? bodyBox(parts[prevIdx], nbOf(prevIdx)) : null;
    let head = null, tail = null;
    if (bF && bP) {
      const cP = [bP.x + bP.w / 2, bP.y + bP.h / 2], cF = [bF.x + bF.w / 2, bF.y + bF.h / 2];
      tail = edgeOut(bP, cP, cF, 6);
      head = edgeOut(bF, cF, cP, 16);
      if (Math.hypot(head[0] - tail[0], head[1] - tail[1]) < 24) tail = null;
    }
    if (!head) {
      const m = marks[focusIdx] || spotPos(parts[focusIdx], stageW, ordered);
      if (m) head = [m.x, m.y];
    }
    if (!head) return;
    const lit = (fn) => (typeof S.g === 'function' ? S.g({ live: ROUTE_GLOW }, fn) : fn());
    S.dim(false, () => {
      if (tail) lit(() => S.path([tail, head], { c: 'c3', w: 'hero', wobble: 0, id: 'route' }));
      if (typeof S.pip === 'function') {
        const pip = () => lit(() => S.pip(head[0], head[1], 18, { c: 'c3', seed: 64, id: 'token' }));
        if (typeof S.g === 'function') S.g({ reg: true }, pip); else pip();
      }
      if (cfg.stopCount > 1 && cfg.sl && cfg.sl.hero) {
        drawStepStrip(S, cfg.sl.hero, seen.length + 1, cfg.stopCount, cfg.fs);
      }
    });
  }

  function drawOverviewReadout(S, sl, c, a) {
    if (!c || !c.readout || !(a > 0.01) || !sl.read) return;
    const box = sl.read, cx = box.x + box.w * 0.5;
    S.hero(() => {
      if (c.readoutLabel) S.math(cx, box.y + box.h * 0.27, c.readoutLabel, { size: 110, a, id: 'ro-label' });
      S.g({ x: cx, y: box.y + box.h * 0.53, scale: mix(0.82, 1, a), a }, () => {
        S.withNums(c, () => S.val(c.readout, 0, 0, { hero: true, size: 210, c: 'c3' }));
      });
    });
  }

  function drawOverviewState(S, cfg) {
    const { overviewFig, sl, parts, reveal, focusIdx, seenSet, showBadges, showFollow, liveP } = cfg;
    const c = overviewFig.computed;
    const ctx = overviewFig.ctx;
    const fs = Math.max(40, ctx.minFont);
    const ordered = Ink.ordered(overviewFig);
    const useBadges = showBadges !== undefined ? Boolean(showBadges) : !ordered;
    const stageW = (Ink.tokens && Ink.tokens.stage && Ink.tokens.stage.w) || 1920;
    const formFig = overviewFig.spec && overviewFig.spec.pattern !== 'follow-one'
      ? { ...overviewFig, spec: { ...overviewFig.spec, pattern: 'follow-one' } }
      : overviewFig;

    if (overviewFig.spec && overviewFig.spec.title && typeof Ink.look === 'function') {
      Ink.look(ctx.look).title(S, overviewFig.spec.title, { a: 1 });
    }

    const marks = [];
    const nameBoxes = new Array(parts.length).fill(null);
    const st = {
      data: overviewFig.data,
      params: overviewFig.params,
      variant: overviewFig.variant,
      computed: c,
      reveal,
      focus: focusIdx != null && focusIdx >= 0 ? focusIdx : null,
      liveP: liveP != null ? liveP : 1,
      t: 0,
      live: focusIdx != null && focusIdx >= 0,
      role: null,
      mark: (i, x, y) => { marks[i] = { x, y }; },
    };
    const Sov = Object.create(S);
    if (typeof S.label === 'function') {
      Sov.label = (x, y, str, o) => {
        const b = S.label(x, y, str, o);
        if (b && (!o || !o._kind)) {
          const low = String(str).trim().toLowerCase();
          let bestIdx = -1, bestDist = Infinity;
          for (let i = 0; i < parts.length; i++) {
            if (String(parts[i].name).trim().toLowerCase() !== low) continue;
            const pb = parts[i].box;
            const d = pb ? Math.abs((b.x + b.w * 0.5) - (pb.x + pb.w * 0.5)) : 0;
            if (d < bestDist) { bestDist = d; bestIdx = i; }
          }
          if (bestIdx >= 0) {
            nameBoxes[bestIdx] = { x: b.x, y: b.y, w: b.w, h: b.h, size: (o && o.size) || fs };
          }
        }
        return b;
      };
    }
    Ink.formIn(Sov, formFig, sl.hero, st);

    const hasFocus = focusIdx != null && focusIdx >= 0;
    if (useBadges) {
      for (let i = 0; i < parts.length; i++) {
        if (hasFocus && showFollow && i === focusIdx) continue;
        const m = marks[i] || spotPos(parts[i], stageW, ordered);
        if (!m) continue;
        // the badge's disc is a small registered shape: keep it in a reg group (no small-shape-offset)
        if (typeof S.g === 'function') S.g({ reg: true }, () => Ink.badge(S, i + 1, m.x, m.y, fs));
        else Ink.badge(S, i + 1, m.x, m.y, fs);
        if (seenSet && seenSet.has(i)) {
          drawSeenTick(S, m.x, m.y, fs);
        }
      }
    } else if (seenSet && seenSet.size > 0) {
      for (let i = 0; i < parts.length; i++) {
        if (!seenSet.has(i) || (hasFocus && i === focusIdx)) continue;
        const nb = nameBoxes[i] || (parts[i] && parts[i].nameBox);
        if (nb) {
          drawNameSeenTick(S, nb, stageW);
        } else {
          const m = marks[i] || spotPos(parts[i], stageW, ordered);
          if (m) drawSeenTick(S, m.x, m.y, fs);
        }
      }
    }

    if (hasFocus && showFollow) drawRoute(S, { ...cfg, fs }, parts, marks, nameBoxes, focusIdx, stageW, ordered);

    drawOverviewReadout(S, sl, c, 1);
  }

  function workedCalcStepSchedule(fig) {
    const map = new Map();
    if (!fig || !fig.spec || fig.spec.pattern !== 'worked-calc' || !fig.computed) return map;
    const c = fig.computed;
    const steps = c.steps || [];
    if (!steps.length) return map;
    const items = c.items || [];
    const M = (Ink.tokens && Ink.tokens.motion && Ink.tokens.motion[fig.ctx && fig.ctx.motion ? fig.ctx.motion : 'calm']) || { move: 0.7, enter: 0.5, hold: 0.9 };
    const R = c.readout || null;
    let row = 0;
    const walk = steps.map((s) => {
      const item = typeof s.focus === 'number' ? s.focus : items.indexOf(s.focus);
      const num = s.num != null && c.nums && c.nums[s.num] ? s.num : null;
      const wRow = num && num !== R ? row++ : -1;
      return { item, focus: s.focus, num, row: wRow };
    });
    const tDrawEnd = 0.2 + 2 * M.move;
    const starts = [tDrawEnd + 0.3];
    for (let k = 0; k < walk.length; k++) {
      const w = walk[k];
      starts.push(starts[k] + M.move + (w.row >= 0 ? M.enter : 0) + M.hold);
    }
    const tF = starts[walk.length];
    for (let k = 0; k < walk.length; k++) {
      const w = walk[k];
      if (!w.num) continue;
      map.set(w.num, {
        start: starts[k],
        revealFrom: starts[k] + M.move * 0.45,
        revealTo: starts[k] + M.move,
        tF,
      });
    }
    return map;
  }

  // A matrix-multiply stop keeps its bands and step values hidden until its first step. (Table bands and bar
  // names now open correctly in the forms themselves, so a tour needs nothing for them.)
  function wrapStopS(S, fig, t, isStatic) {
    if (isStatic || !fig || !fig.form) return S;
    const isMatMul = fig.form.id === 'matrix' && fig.variant === 'multiply' && fig.spec && fig.spec.pattern === 'worked-calc';
    if (!isMatMul) return S;

    const stepMap = workedCalcStepSchedule(fig);
    let tF = Infinity;
    if (stepMap && stepMap.size) {
      for (const e of stepMap.values()) { tF = e.tF; break; }
    }
    let lastState = null;

    const W = Object.create(S);
    W._onFormState = (f, st) => {
      lastState = st;
      if (typeof S._onFormState === 'function') S._onFormState(f, st);
    };
    W.rect = (x, y, w, h, st) => {
      const id = st && st.id;
      if ((id === 'band-a' || id === 'band-b' || id === 'band-c') && t < tF && (!lastState || lastState.focus == null)) return;
      return S.rect(x, y, w, h, st);
    };
    W.val = (id, x, y, o) => {
      if (stepMap && stepMap.has(id)) {
        const e = stepMap.get(id);
        const gate = clamp((t - e.revealFrom) / Math.max(1e-6, e.revealTo - e.revealFrom), 0, 1);
        if (gate <= 0.01) return { x, y, w: 0, h: 0 };
        return S.val(id, x, y, { ...(o || {}), a: ((o && o.a != null) ? o.a : 1) * gate });
      }
      return S.val(id, x, y, o);
    };
    return W;
  }

  function findStopTiming(stopBuilt, stopFig, stopDur) {
    const c = (stopFig && stopFig.computed) || { nums: {}, items: [], steps: [] };
    const pat = stopFig && stopFig.spec && stopFig.spec.pattern;
    const formId = stopFig && stopFig.form && stopFig.form.id;
    const variant = stopFig && stopFig.variant;
    const computedIds = new Set();
    if (c.readout) computedIds.add(c.readout);
    if (formId === 'matrix' && variant === 'multiply' && Array.isArray(c.steps)) {
      for (const s of c.steps) if (s && s.num) computedIds.add(s.num);
    }
    if (computedIds.size === 0 && c.nums) {
      for (const [k, v] of Object.entries(c.nums)) {
        if (v && v.shown) computedIds.add(k);
      }
    }
    const lookupRow = (formId === 'table' && variant === 'lookup' && c.geom && Array.isArray(c.geom.hit) && c.geom.hit[0] != null)
      ? c.geom.hit[0]
      : null;
    const nItems = (c.items || []).length;

    const samples = [];
    const nSteps = Math.max(1, Math.round(stopDur / 0.05));
    for (let s = 0; s <= nSteps; s++) {
      const t = Math.min(stopDur, +(s * 0.05).toFixed(4));
      let anyCount = 0;
      let solidCount = 0;
      let gAlpha = 1;
      let hasComputed = false;
      let lastFormState = null;
      const bump = (st) => {
        const obj = (st && typeof st === 'object' && !Array.isArray(st)) ? st : null;
        const a = gAlpha * (obj && obj.a != null ? obj.a : 1);
        const dr = obj && obj.draw != null ? obj.draw : 1;
        if (a <= 0.01 || dr <= 0.01) return;
        anyCount++;
        if (a >= 0.70 && dr >= 0.85) solidCount++;
      };
      const no = () => {};
      const Srec = {
        look: { id: 'plate', fonts: { display: 'sans-serif', label: 'sans-serif', num: 'sans-serif', hand: 'sans-serif' } },
        pal: { dark: false },
        _onFormState(_f, st) { lastFormState = st; },
        g(o, fn) {
          if (typeof o === 'function') { fn = o; o = {}; }
          const nextA = gAlpha * (o && o.a != null ? o.a : 1);
          if (nextA <= 0.01) return;
          const prevA = gAlpha;
          gAlpha = nextA;
          try { if (fn) fn(); } finally { gAlpha = prevA; }
        },
        dim: (f, fn) => fn && fn(),
        hero: (fn) => fn(),
        clip: (b, fn) => fn(),
        withNums: (cc, fn) => fn(),
        issue: no,
        line: (_1, _2, _3, _4, st) => bump(st),
        arrow: (_1, _2, _3, _4, st) => bump(st),
        rect: (_1, _2, _3, _4, st) => {
          bump(st);
          const a = gAlpha * (st && st.a != null ? st.a : 1);
          if (a > 0.01 && st && st.id === 'band-row') hasComputed = true;
        },
        circle: (_1, _2, _3, st) => bump(st),
        dot: (_1, _2, _3, st) => bump(st),
        ring: (_1, _2, _3, st) => bump(st),
        wedge: (_1, _2, _3, _4, _5, st) => bump(st),
        arc: (_1, _2, _3, _4, _5, st) => bump(st),
        wave: (_1, _2, _3, _4, st) => bump(st),
        brace: (_1, _2, y, st) => { bump(st); return [0, y]; },
        bar: (_1, _2, _3, _4, _5, st) => bump(st),
        path: (_1, st) => bump(st),
        poly: (_1, st) => bump(st),
        part: (_1, _2, _3, _4, st) => bump(st),
        sticker: (_1, _2, _3, _4, st) => bump(st),
        label: (_1, _2, _3, st) => { bump(st); return { x: 0, y: 0, w: 10, h: 10 }; },
        tag: (_1, _2, _3, st) => { bump(st); return { x: 0, y: 0, w: 10, h: 10 }; },
        note: (_1, _2, _3, st) => { bump(st); return { x: 0, y: 0, w: 10, h: 10 }; },
        math: (_1, _2, _3, st) => bump(st),
        num: (_1, _2, _3, st) => {
          bump(st);
          const a = gAlpha * (st && st.a != null ? st.a : 1);
          if (a > 0.01 && st && st.hero) hasComputed = true;
          return { x: 0, y: 0, w: 10, h: 10 };
        },
        val: (id, _2, _3, st) => {
          bump(st);
          const a = gAlpha * (st && st.a != null ? st.a : 1);
          if (a > 0.01 && (computedIds.has(id) || (st && st.hero))) hasComputed = true;
          return { x: 0, y: 0, w: 10, h: 10 };
        },
        axes: (cfg) => ({ px: (v) => cfg.x, py: (v) => cfg.y, curve: no, area: no, dot: no }),
        table: () => bump({}),
        tw: (tt, a, b) => clamp((tt - a) / ((b - a) || 1e-9), 0, 1),
        mix,
        clamp,
        enter: (tt, t0, d) => clamp((tt - t0) / (d || 0.4), 0, 1),
        pulse: () => 0,
        key: (tt, ks) => {
          if (!ks || !ks.length) return 0;
          if (tt <= ks[0][0]) return ks[0][1];
          for (let i = 1; i < ks.length; i++) {
            if (tt < ks[i][0]) {
              const p = clamp((tt - ks[i - 1][0]) / ((ks[i][0] - ks[i - 1][0]) || 1e-9), 0, 1);
              return Array.isArray(ks[i - 1][1])
                ? ks[i - 1][1].map((v, j) => mix(v, ks[i][1][j], p))
                : mix(ks[i - 1][1], ks[i][1], p);
            }
          }
          return ks[ks.length - 1][1];
        },
        rnd: () => 0.5,
        data: (h) => 'data:' + h,
      };
      const Sw = wrapStopS(Srec, stopFig, t, false, stopDur);
      try { stopBuilt.draw(Sw, t); } catch {}
      if (lookupRow != null && lastFormState && Ink.itemP(lastFormState.reveal, lookupRow, nItems) > 0.002) {
        hasComputed = true;
      }
      const hasStepFocus = pat === 'worked-calc' && Boolean(lastFormState && lastFormState.focus != null && lastFormState.liveP > 0.01);
      const hasStaticReveal = formId === 'matrix' && variant === 'multiply' && pat === 'worked-calc' && Boolean(lastFormState && lastFormState.reveal >= 1);
      samples.push({ t, anyCount, solidCount, hasComputed, hasStepFocus, hasStaticReveal });
    }

    const firstCompSample = samples.find((x) => x.hasComputed);
    const firstComputedT = firstCompSample ? firstCompSample.t : null;
    let maxT = firstComputedT != null ? Math.max(0, +(firstComputedT - 0.05).toFixed(4)) : Math.min(stopDur, 1.25);

    if (pat === 'worked-calc') {
      const firstFocusSample = samples.find((x) => x.hasStepFocus || x.hasStaticReveal);
      if (firstFocusSample && samples.some((x) => x.t < firstFocusSample.t && x.solidCount >= 1 && !x.hasComputed)) {
        maxT = Math.min(maxT, Math.max(0, +(firstFocusSample.t - 0.05).toFixed(4)));
      }
    } else if (pat === 'build-up' && nItems >= 2) {
      const M = (Ink.tokens && Ink.tokens.motion && Ink.tokens.motion[stopFig.ctx && stopFig.ctx.motion ? stopFig.ctx.motion : 'calm']) || { move: 0.7, hold: 0.9 };
      const tItem1 = 0.3 + M.move + M.hold;
      const cap1 = Math.max(0, +(tItem1 - 0.05).toFixed(4));
      if (samples.some((x) => x.t <= cap1 && x.solidCount >= 1 && !x.hasComputed)) {
        maxT = Math.min(maxT, cap1);
      }
    }

    const cand = samples.filter((x) => x.t <= maxT + 1e-9 && !x.hasComputed);
    let tLead = 0;
    const maxSolid = cand.reduce((m, x) => Math.max(m, x.solidCount), 0);
    if (maxSolid > 0) {
      const solidCands = cand.filter((x) => x.solidCount === maxSolid);
      tLead = solidCands[solidCands.length - 1].t;
    } else {
      const anyCands = cand.filter((x) => x.anyCount > 0);
      if (anyCands.length) tLead = anyCands[anyCands.length - 1].t;
    }
    return { tLead, firstComputedT };
  }

  function drawSceneWithTitle(S, st, t, lookObj, isStatic) {
    const built = st.built || st;
    if (built.title && built.title.text && typeof lookObj.title === 'function') {
      const hold = built.title.hold || 'intro';
      const ta = hold === 'stay' ? 1 : (1 - clamp((isStatic ? 0 : t - 1.4) / 0.6, 0, 1));
      if (ta > 0.01) lookObj.title(S, built.title.text, { a: ta });
    }
    const Sd = st.fig ? wrapStopS(S, st.fig, t, isStatic, st.dur) : S;
    built.draw(Sd, isStatic ? 0 : t);
  }

  Ink._prepareTourPayload = function (payload, opts) {
    const o = opts || {};
    const comp = o.comp || 'timed';
    const target = o.target || (comp === 'static' ? 'slide' : 'html');
    const ovSpec = { ...payload.overview };
    if (payload.look) ovSpec.look = payload.look;
    if (payload.pal) ovSpec.pal = payload.pal;
    if (payload.intro === 'build' && comp === 'timed') {
      ovSpec.pattern = 'build-up';
    }
    const ovStaticRes = Ink.resolve(ovSpec, { comp: 'static', target });
    if (!ovStaticRes.ok) throw new Error(`Ink.tour(${payload.id}): overview ${ovStaticRes.errors[0]}`);
    const overviewFig = ovStaticRes.fig;
    const layout = overviewLayout(overviewFig);
    const sl = Ink.slots(layout, overviewFig.ctx);
    const parts = Ink.partBoxes(overviewFig, sl.hero);

    let introBuilt = null;
    if (payload.intro === 'build' && comp === 'timed') {
      const ovTimedRes = Ink.resolve(ovSpec, { comp: 'timed', target });
      if (!ovTimedRes.ok) throw new Error(`Ink.tour(${payload.id}): overview timed ${ovTimedRes.errors[0]}`);
      introBuilt = Ink.pattern('build-up').build(ovTimedRes.fig);
    }

    const stops = payload.stops.map((st) => {
      const sSpec = { ...st.spec, look: overviewFig.ctx.look, pal: overviewFig.ctx.pal };
      const sRes = Ink.resolve(sSpec, { comp, target });
      if (!sRes.ok) throw new Error(`Ink.tour(${payload.id}): stop ${st.partName}: ${sRes.errors[0]}`);
      const sFig = sRes.fig;
      const built = Ink.pattern(sFig.spec.pattern).build(sFig);
      const part = parts[st.partIndex];
      const dur = sFig.comp === 'static' ? 1 : built.dur;
      const timing = sFig.comp === 'static' ? { tLead: 0, firstComputedT: null } : findStopTiming(built, sFig, dur);
      return {
        ...st,
        fig: sFig,
        built,
        dur,
        tLead: timing.tLead,
        firstComputedT: timing.firstComputedT,
        part,
      };
    });

    const tl = Ink.tourTimeline({
      introDur: introBuilt ? introBuilt.dur : 0,
      stops: stops.map((s) => ({ dur: s.dur })),
    });

    return { overviewFig, layout, sl, parts, introBuilt, stops, tl };
  };

  Ink.tour = function (payload) {
    const prep = Ink._prepareTourPayload(payload, { comp: 'timed', target: payload.target || 'html' });
    const { overviewFig, layout, sl, parts, introBuilt, stops, tl } = prep;
    const lookObj = typeof Ink.look === 'function' ? Ink.look(overviewFig.ctx.look) : { title: null };
    const seenAtStop = (k) => {
      const s = new Set();
      for (let j = 0; j < k; j++) s.add(stops[j].partIndex);
      return s;
    };
    const allSeen = new Set(stops.map((s) => s.partIndex));
    const showBadges = !Ink.ordered(overviewFig);

    const findSeg = (t) => {
      for (let i = 0; i < tl.segments.length; i++) {
        const sg = tl.segments[i];
        if (t < sg.t1 || i === tl.segments.length - 1) return sg;
      }
      return tl.segments[tl.segments.length - 1];
    };

    const layers = (t) => {
      const seg = findSeg(t);
      const TM = Ink.TOUR_TIMING;
      if (seg.kind === 'intro' && introBuilt) {
        return {
          clip: false,
          under: { visible: false },
          over: {
            visible: true,
            opacity: 1,
            transform: '',
            draw: (S) => introBuilt.draw(S, t - seg.t0),
          },
        };
      }
      if (seg.kind === 'overview-hold') {
        return {
          clip: false,
          under: { visible: false },
          over: {
            visible: true,
            opacity: 1,
            transform: '',
            cacheKey: 'ov-hold',
            draw: (S) => drawOverviewState(S, {
              overviewFig, sl, parts, reveal: 1, focusIdx: null, seenSet: null, showBadges, showFollow: false,
            }),
          },
        };
      }
      if (seg.kind === 'zoom-in') {
        const k = seg.stop;
        const st = stops[k];
        const u = clamp((t - seg.t0) / seg.dur, 0, 1);
        const cam = Ink.tourCamera(st.part && st.part.box, u);
        const fadeStart = seg.t1 - TM.fade;
        const fadeU = t <= fadeStart ? 0 : clamp((t - fadeStart) / TM.fade, 0, 1);
        const seenBefore = seenAtStop(k);
        return {
          clip: u > 0.001,
          under: {
            visible: fadeU > 0.002,
            opacity: fadeU,
            transform: '',
            cacheKey: `stop-${k}-start`,
            draw: (S) => drawSceneWithTitle(S, st, st.tLead, lookObj, false),
          },
          over: {
            visible: 1 - fadeU > 0.002,
            opacity: 1 - fadeU,
            transform: cam.css,
            dimAlpha: 0.35,
            cacheKey: `ov-focus-${k}`,
            draw: (S) => drawOverviewState(S, {
              overviewFig, sl, parts, reveal: 1, focusIdx: st.partIndex, seenSet: seenBefore, showBadges, showFollow: true, liveP: 1, stopCount: stops.length,
            }),
          },
        };
      }
      if (seg.kind === 'stop-play') {
        const k = seg.stop;
        const st = stops[k];
        const u = clamp((t - seg.t0) / seg.dur, 0, 1);
        const tStop = mix(st.tLead, st.dur, u);
        return {
          clip: false,
          under: {
            visible: true,
            opacity: 1,
            transform: '',
            draw: (S) => drawSceneWithTitle(S, st, tStop, lookObj, false),
          },
          over: { visible: false },
        };
      }
      if (seg.kind === 'stop-hold') {
        const k = seg.stop;
        const st = stops[k];
        return {
          clip: false,
          under: {
            visible: true,
            opacity: 1,
            transform: '',
            cacheKey: `stop-${k}-end`,
            draw: (S) => drawSceneWithTitle(S, st, st.dur, lookObj, false),
          },
          over: { visible: false },
        };
      }
      if (seg.kind === 'zoom-out') {
        const k = seg.stop;
        const st = stops[k];
        const u = clamp((t - seg.t0) / seg.dur, 0, 1);
        const p = 1 - u;
        const cam = Ink.tourCamera(st.part && st.part.box, p);
        const fadeU = clamp((t - seg.t0) / TM.fade, 0, 1);
        const seenAfter = seenAtStop(k + 1);
        return {
          clip: p > 0.001,
          under: {
            visible: 1 - fadeU > 0.002,
            opacity: 1 - fadeU,
            transform: '',
            cacheKey: `stop-${k}-end`,
            draw: (S) => drawSceneWithTitle(S, st, st.dur, lookObj, false),
          },
          over: {
            visible: fadeU > 0.002,
            opacity: fadeU,
            transform: cam.css,
            dimAlpha: 0.35,
            cacheKey: `ov-seen-${k}`,
            draw: (S) => drawOverviewState(S, {
              overviewFig, sl, parts, reveal: 1, focusIdx: null, seenSet: seenAfter, showBadges, showFollow: false,
            }),
          },
        };
      }
      return {
        clip: false,
        under: { visible: false },
        over: {
          visible: true,
          opacity: 1,
          transform: '',
          cacheKey: 'ov-final',
          draw: (S) => drawOverviewState(S, {
            overviewFig, sl, parts, reveal: 1, focusIdx: null, seenSet: allSeen, showBadges, showFollow: false,
          }),
        },
      };
    };

    Ink._meta = Ink._meta || {};
    Ink._meta[payload.id] = {
      id: payload.id,
      comp: 'timed',
      target: payload.target || 'html',
      isTour: true,
      dur: tl.dur,
      assertions: [],
    };
    Ink.scene({
      id: payload.id,
      dur: tl.dur,
      seed: overviewFig.ctx.bgSeed,
      layout,
      static: false,
      isTour: true,
      swap: Boolean(overviewFig.ctx.swap),
      tourMeta: { tl, parts, stops: stops.map((s) => ({ at: s.at, partIndex: s.partIndex, partName: s.partName, dur: s.dur, tLead: s.tLead, firstComputedT: s.firstComputedT })) },
      draw(S, t) {
        const res = layers(t);
        if (res.over && res.over.visible) res.over.draw(S);
        else if (res.under && res.under.visible) res.under.draw(S);
      },
      layers,
    });
    return payload.id;
  };

  Ink.tourFrameScene = function (sceneId, payload, frameDef, opts) {
    const o = opts || {};
    const comp = o.comp || 'static';
    const target = o.target || (comp === 'static' ? 'slide' : 'html');
    const ovSpec = { ...payload.overview };
    if (payload.look) ovSpec.look = payload.look;
    if (payload.pal) ovSpec.pal = payload.pal;
    const isBuildOverview = frameDef.kind === 'overview' && payload.intro === 'build' && comp === 'timed';
    if (isBuildOverview) ovSpec.pattern = 'build-up';

    const ovRes = Ink.resolve(ovSpec, { comp: isBuildOverview ? 'timed' : 'static', target });
    if (!ovRes.ok) throw new Error(`Ink.tourFrameScene(${sceneId}): ${ovRes.errors[0]}`);
    const overviewFig = ovRes.fig;
    const layout = overviewLayout(overviewFig);
    const sl = Ink.slots(layout, overviewFig.ctx);
    const parts = Ink.partBoxes(overviewFig, sl.hero);
    const lookObj = typeof Ink.look === 'function' ? Ink.look(overviewFig.ctx.look) : { title: null };

    if (frameDef.kind === 'stop') {
      const st = payload.stops[frameDef.stopIndex];
      const sSpec = { ...st.spec, look: overviewFig.ctx.look, pal: overviewFig.ctx.pal };
      const sRes = Ink.resolve(sSpec, { comp, target });
      if (!sRes.ok) throw new Error(`Ink.tourFrameScene(${sceneId}): ${sRes.errors[0]}`);
      const sFig = sRes.fig;
      const built = Ink.pattern(sFig.spec.pattern).build(sFig);
      const isStatic = sFig.comp === 'static';
      const dur = isStatic ? 1 : built.dur;
      Ink._meta = Ink._meta || {};
      Ink._meta[sceneId] = { id: sceneId, comp: sFig.comp, target: sFig.target, assertions: sFig.assertions };
      Ink.scene({
        id: sceneId,
        dur,
        seed: sFig.ctx.bgSeed,
        layout: built.layout,
        title: built.title || null,
        static: isStatic,
        swap: Boolean(sFig.ctx.swap),
        draw: (S, t) => built.draw(wrapStopS(S, sFig, t, isStatic, dur), isStatic ? 0 : t),
      });
      return sceneId;
    }

    if (isBuildOverview) {
      const built = Ink.pattern('build-up').build(overviewFig);
      Ink._meta = Ink._meta || {};
      Ink._meta[sceneId] = { id: sceneId, comp: 'timed', target, assertions: overviewFig.assertions };
      Ink.scene({
        id: sceneId,
        dur: built.dur,
        seed: overviewFig.ctx.bgSeed,
        layout,
        title: built.title || null,
        static: false,
        swap: Boolean(overviewFig.ctx.swap),
        draw: built.draw,
      });
      return sceneId;
    }

    const seenSet = new Set(frameDef.seen || []);
    const focusIdx = frameDef.kind === 'focus' ? frameDef.partIndex : null;
    const showBadges = !Ink.ordered(overviewFig);
    Ink._meta = Ink._meta || {};
    Ink._meta[sceneId] = { id: sceneId, comp: 'static', target, assertions: overviewFig.assertions };
    Ink.scene({
      id: sceneId,
      dur: 1,
      seed: overviewFig.ctx.bgSeed,
      layout,
      static: true,
      swap: Boolean(overviewFig.ctx.swap),
      layers: () => ({
        clip: false,
        under: { visible: false },
        over: {
          visible: true,
          opacity: 1,
          transform: '',
          dimAlpha: focusIdx != null ? 0.35 : undefined,
          draw: (S) => drawOverviewState(S, {
            overviewFig,
            sl,
            parts,
            reveal: 1,
            focusIdx,
            seenSet,
            showBadges,
            showFollow: focusIdx != null,
            liveP: 1,
            stopCount: (payload.stops || []).length,
          }),
        },
      }),
      draw(S) {
        drawOverviewState(S, {
          overviewFig,
          sl,
          parts,
          reveal: 1,
          focusIdx,
          seenSet,
          showBadges,
          showFollow: focusIdx != null,
          liveP: 1,
          stopCount: (payload.stops || []).length,
        });
      },
    });
    return sceneId;
  };
})(typeof window !== 'undefined' ? window : globalThis);
