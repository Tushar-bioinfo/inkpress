(function (global) {
  'use strict';

  // Ink.micro: Instrument-register precision micro-kit (DESIGN.md §2.4 / §4).
  // Runs inside S.g({ reg: true }) with wobble: 0, off: false, zero raw hex, >= 34 px text,
  // and occupancy-aware label placement (Ink.micro.label).
  const Ink = (global.Ink = global.Ink || {});
  const clamp = Ink.clamp || ((v, lo, hi) => (v < lo ? lo : v > hi ? hi : v));
  const mix = Ink.mix || ((a, b, t) => a + (b - a) * p);

  function mixNum(a, b, t) {
    return a + (b - a) * t;
  }

  const STROKE_TABLE = {
    hair: 1.25,
    fine: 2,
    guide: 3,
    mark: 5,
    hero: 7,
  };

  function isDark(S) {
    return Boolean(S && S.pal && S.pal.dark);
  }

  function isMuted(S, opts) {
    return Boolean((opts && opts.mute) || (S && S._inkMute) || global.__inkMute);
  }

  /** Resolve instrument-register stroke width in px, maintaining stroke invariance under explicit & camera scale. */
  function w(S, token, scale) {
    const camSc = clamp(Number(S && S._cameraScale) || 1, 0.45, 2.5);
    const sc = Math.max(0.05, (Number(scale) || 1) * camSc);
    let px;
    if (typeof token === 'number' && Number.isFinite(token)) {
      px = token;
    } else if (token === 'hair') {
      px = isDark(S) ? 1.5 : 1.25;
    } else if (STROKE_TABLE[token] != null) {
      px = STROKE_TABLE[token];
    } else {
      px = 2;
    }
    if (isDark(S) && px < 1.5) px = 1.5;
    return px / sc;
  }

  /** Run fn inside S.g({ reg: true }) safely on real S or test mocks. */
  function withReg(S, fn, extra) {
    if (S && typeof S.g === 'function') {
      S.g(Object.assign({ reg: true }, extra || {}), fn);
    } else if (fn) {
      fn();
    }
  }

  // ---------- V5 craft helpers (W1-B: V4 riso stock / 4B pencil / crayon over public S.* + Ink.riso) ----------
  // Every redesigned helper draws its V4 look only when the stage exposes the riso primitives
  // (S.cell / S.crayon / S.pip, Ink.riso). Headless recorders and test mocks fall back to the V3 path.
  const DEFAULT_WITHIN = { x: 74, y: 74, w: 1772, h: 932 };
  const TAU = Math.PI * 2;

  function isRiso(S) {
    return Boolean(S && typeof S.cell === 'function' && typeof S.crayon === 'function' && typeof S.pip === 'function'
      && Ink.riso && typeof Ink.riso.cell === 'function');
  }

  /** Rounded-rectangle outline points (clockwise from the top-right corner arc). */
  function rrPts(x, y, width, height, r, n) {
    const k = n || 5;
    const q = Math.max(0.5, Math.min(r, width * 0.5, height * 0.5));
    const pts = [];
    const arc = (cx, cy, a0) => {
      for (let i = 0; i <= k; i++) {
        const ang = a0 + (i / k) * Math.PI * 0.5;
        pts.push([cx + q * Math.cos(ang), cy + q * Math.sin(ang)]);
      }
    };
    arc(x + width - q, y + q, -Math.PI * 0.5);
    arc(x + width - q, y + height - q, 0);
    arc(x + q, y + height - q, Math.PI * 0.5);
    arc(x + q, y + q, Math.PI);
    return pts;
  }

  /** Stadium (capsule) centred at (cx, cy) along unit axis (ax, ay): half-length hl, half-thickness ht. */
  function stadiumPts(cx, cy, ax, ay, hl, ht) {
    const nx = -ay, ny = ax, L = Math.max(0, hl - ht), pts = [];
    for (let i = 0; i <= 8; i++) {
      const ang = -Math.PI * 0.5 + (i / 8) * Math.PI, u = Math.cos(ang) * ht, v = Math.sin(ang) * ht;
      pts.push([cx + ax * (L + u) + nx * v, cy + ay * (L + u) + ny * v]);
    }
    for (let i = 0; i <= 8; i++) {
      const ang = Math.PI * 0.5 + (i / 8) * Math.PI, u = Math.cos(ang) * ht, v = Math.sin(ang) * ht;
      pts.push([cx + ax * (-L + u) + nx * v, cy + ay * (-L + u) + ny * v]);
    }
    return pts;
  }

  /** Plate-shadow ink: the fixed DEEP riso stock on dark palettes (never a bright hue), c4 on light ones. */
  function shadeTok(S) {
    if (isDark(S) && typeof S.data === 'function' && Ink.riso && Ink.riso.DEEP) return S.data(Ink.riso.DEEP);
    return 'c4';
  }

  function growBox(b, p) {
    return { x: b.x - p, y: b.y - p, w: b.w + p * 2, h: b.h + p * 2 };
  }

  // Measured text width in the active look's face, weight and tracking (null when no canvas: tests, Node).
  let canMeasure = null;
  function measuredWidth(S, str, size, font) {
    const R = Ink.riso;
    const F = S && S.look && S.look.fonts;
    if (!R || typeof R.textWidth !== 'function' || !F) return null;
    if (canMeasure == null) {
      try { canMeasure = Boolean(R.canvas); } catch (e) { canMeasure = false; }
    }
    if (!canMeasure) return null;
    const fk = font || 'label';
    const fam = F[fk] || F.label;
    if (!fam) return null;
    const wt = F[fk + 'Weight'] || (fk === 'display' || fk === 'num' ? 800 : 600);
    const tr = String(F[fk + 'Tracking'] || '0em').trim();
    const trackPx = tr.endsWith('em') ? parseFloat(tr) * size : tr.endsWith('px') ? parseFloat(tr) : 0;
    const txt = String(str);
    const wpx = R.textWidth(txt, size, fam, wt);
    return Number.isFinite(wpx) && wpx > 0 ? wpx + (Number.isFinite(trackPx) ? trackPx : 0) * txt.length : null;
  }

  /** 3-plane depth styling defaults: context | structure | subject. */
  function plane(S, name, opts) {
    const o = opts || {};
    if (name === 'context') {
      return {
        c: o.c || 'mute',
        a: o.a != null ? o.a : (isDark(S) ? 0.50 : 0.45),
        w: w(S, o.w || 'hair', o.scale),
      };
    }
    if (name === 'structure') {
      return {
        c: o.c || 'ink',
        a: o.a != null ? o.a : (o.secondary ? 0.62 : 0.88),
        w: w(S, o.w || 'fine', o.scale),
      };
    }
    return {
      c: o.c || 'c1',
      a: o.a != null ? o.a : 1,
      w: w(S, o.w || 'mark', o.scale),
    };
  }

  // ---------- Frame Occupancy Map & Collision-Aware Labels (X1) ----------

  function ensureOcc(S) {
    if (!S) return null;
    if (!S._microOcc) {
      S._microOcc = {
        labels: [],
        boxes: [],
        lines: [],
        within: { x: 74, y: 74, w: 1772, h: 932 },
        overlaps: [],
      };
    }
    return S._microOcc;
  }

  function beginFrame(S, opts) {
    if (!S) return null;
    const o = opts || {};
    S._microOcc = {
      labels: [],
      boxes: [],
      lines: [],
      within: o.within || { x: 74, y: 74, w: 1772, h: 932 },
      overlaps: [],
    };
    return S._microOcc;
  }

  function resetOcc(S) {
    return beginFrame(S);
  }

  function boxesOverlap(a, b, pad) {
    const p = pad || 0;
    return a.x - p < b.x + b.w && a.x + a.w + p > b.x && a.y - p < b.y + b.h && a.y + a.h + p > b.y;
  }

  function segHitsBox(x0, y0, x1, y1, r) {
    let t0 = 0, t1 = 1;
    const dx = x1 - x0, dy = y1 - y0;
    const checks = [[-dx, x0 - r.x], [dx, r.x + r.w - x0], [-dy, y0 - r.y], [dy, r.y + r.h - y0]];
    for (let i = 0; i < 4; i++) {
      const pp = checks[i][0], qq = checks[i][1];
      if (Math.abs(pp) < 1e-9) {
        if (qq < 0) return false;
      } else {
        const tt = qq / pp;
        if (pp < 0) { if (tt > t1) return false; if (tt > t0) t0 = tt; }
        else { if (tt < t0) return false; if (tt < t1) t1 = tt; }
      }
    }
    return t1 >= t0;
  }

  function reserveBox(S, box) {
    const occ = ensureOcc(S);
    if (!occ || !box || !(box.w > 0 && box.h > 0)) return;
    occ.boxes.push({ x: box.x, y: box.y, w: box.w, h: box.h });
  }

  function reserveLine(S, x1, y1, x2, y2) {
    const occ = ensureOcc(S);
    if (!occ) return;
    occ.lines.push([x1, y1, x2, y2]);
  }

  function checkOverlaps(S, pad) {
    const occ = ensureOcc(S);
    if (!occ) return [];
    const p = pad != null ? pad : 2;
    const hits = [];
    for (let i = 0; i < occ.labels.length; i++) {
      for (let j = i + 1; j < occ.labels.length; j++) {
        const A = occ.labels[i], B = occ.labels[j];
        if (boxesOverlap(A.box, B.box, p)) {
          hits.push({ a: A.text, b: B.text, boxA: A.box, boxB: B.box });
        }
      }
    }
    return hits;
  }

  function estimateTextBox(cx, cy, str, size, anchor, isMath, S, font) {
    const clean = isMath
      ? String(str).replace(/\\[a-zA-Z]+/g, 'x').replace(/[{}]/g, '')
      : String(str);
    const charW = isMath ? 0.56 : 0.60;
    const measured = !isMath && S ? measuredWidth(S, clean, size, font) : null;
    const wBox = measured != null ? measured : Math.max(size * 0.85, clean.length * size * charW);
    const hBox = size * 0.94;
    const x = anchor === 'start' ? cx : anchor === 'end' ? cx - wBox : cx - wBox * 0.5;
    return { x, y: cy - hBox * 0.5, w: wBox, h: hBox };
  }

  /**
   * Collision-aware label placement helper (Opus Task #1 / X1).
   * Tries preferred position + 8 surrounding directions against placed labels, boxes, and lines.
   */
  function label(S, text, anchorPos, opts) {
    const o = opts || {};
    if (isMuted(S, o) || text == null || text === '') return null;
    const str = String(text);
    const size = Math.max(34, Number(o.size) || 34);
    const anchor = o.anchor || 'middle';
    const isMath = Boolean(o.math || (str.indexOf('\\') !== -1 && typeof S.math === 'function'));
    const ax = Array.isArray(anchorPos) ? anchorPos[0] : (anchorPos && anchorPos.x != null ? anchorPos.x : 0);
    const ay = Array.isArray(anchorPos) ? anchorPos[1] : (anchorPos && anchorPos.y != null ? anchorPos.y : 0);

    const occ = ensureOcc(S);
    // A paper pill grows the label's footprint; keep pills, not just glyphs, apart.
    const pillRaw = o.knockoutPill != null ? o.knockoutPill : o.knockout;
    const pillPadX = pillRaw ? ((typeof pillRaw === 'object' && pillRaw.padX != null) ? pillRaw.padX : 10) : 0;
    const clear = (o.clear != null ? o.clear : 10) + pillPadX * 2;
    const within = o.within || (occ && occ.within) || { x: 74, y: 74, w: 1772, h: 932 };

    let chosenX = ax;
    let chosenY = ay;
    const fontKey = o.font || 'num';
    let chosenBox = estimateTextBox(ax, ay, str, size, anchor, isMath, S, fontKey);

    if (!o.allowOverlap && occ) {
      const prefMap = {
        center: [0, 0], top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0],
        tr: [1, -1], tl: [-1, -1], br: [1, 1], bl: [-1, 1],
      };
      const baseDirs = [
        [0, 0], [0, -1], [0, 1], [1, 0], [-1, 0],
        [0.71, -0.71], [-0.71, -0.71], [0.71, 0.71], [-0.71, 0.71],
      ];
      if (o.prefer && prefMap[o.prefer]) {
        const pd = prefMap[o.prefer];
        const pn = Math.hypot(pd[0], pd[1]) || 1;
        baseDirs.unshift([pd[0] / pn, pd[1] / pn]);
      }

      // Wider rings so a crowded anchor (4+ labels on one point) still finds free slots before overlapping.
      const radii = o.fixed ? [0] : [0, 16, 30, 46, 66, 92, 124, 160];
      const checkObs = o.avoidObstacles !== false;
      let bestCand = null;
      let bestPenalty = Infinity;

      for (let ri = 0; ri < radii.length; ri++) {
        const rad = radii[ri];
        for (let di = 0; di < baseDirs.length; di++) {
          const [ux, uy] = baseDirs[di];
          if (rad === 0 && (ux !== 0 || uy !== 0)) continue;
          const cx = ax + ux * rad;
          const cy = ay + uy * rad;
          const cand = estimateTextBox(cx, cy, str, size, anchor, isMath, S, fontKey);
          const inBounds = cand.x >= within.x && cand.x + cand.w <= within.x + within.w
            && cand.y >= within.y && cand.y + cand.h <= within.y + within.h;

          let lblHit = false;
          for (let li = 0; li < occ.labels.length; li++) {
            if (boxesOverlap(cand, occ.labels[li].box, clear)) { lblHit = true; break; }
          }
          let obsHit = false;
          if (!lblHit && checkObs) {
            for (let bi = 0; bi < occ.boxes.length; bi++) {
              if (boxesOverlap(cand, occ.boxes[bi], 6)) { obsHit = true; break; }
            }
            if (!obsHit) {
              const padBox = { x: cand.x - 4, y: cand.y - 4, w: cand.w + 8, h: cand.h + 8 };
              for (let lni = 0; lni < occ.lines.length; lni++) {
                const ln = occ.lines[lni];
                if (segHitsBox(ln[0], ln[1], ln[2], ln[3], padBox)) { obsHit = true; break; }
              }
            }
          }

          if (inBounds && !lblHit && !obsHit) {
            chosenX = cx; chosenY = cy; chosenBox = cand;
            bestPenalty = 0;
            break;
          }
          const pen = (lblHit ? 1000 : 0) + (obsHit ? 200 : 0) + (!inBounds ? 400 : 0) + rad;
          if (pen < bestPenalty) {
            bestPenalty = pen;
            bestCand = { cx, cy, cand, lblHit };
          }
        }
        if (bestPenalty === 0) break;
      }

      if (bestPenalty > 0 && bestCand) {
        chosenX = bestCand.cx;
        chosenY = bestCand.cy;
        chosenBox = bestCand.cand;
        if (bestCand.lblHit && typeof S.issue === 'function') {
          S.issue('text-overlap', `Label "${str}" collides with an earlier label`);
        }
      }
    }

    const pillOpt = o.knockoutPill != null ? o.knockoutPill : o.knockout;
    if (pillOpt && chosenBox && chosenBox.w > 0 && chosenBox.h > 0 && isRiso(S)) {
      // V5 option A: paper stock pill with a quiet 4B rim (a riso cell, never a flat paper card).
      const po = typeof pillOpt === 'object' ? pillOpt : {};
      const padX = po.padX != null ? po.padX : 10;
      const padY = po.padY != null ? po.padY : 4;
      const pbx = chosenBox.x - padX, pby = chosenBox.y - padY;
      const pbw = chosenBox.w + padX * 2, pbh = chosenBox.h + padY * 2;
      S.cell(rrPts(pbx, pby, pbw, pbh, Math.min(22, pbh * 0.5)), {
        hollow: true, fillAlpha: po.fillAlpha != null ? po.fillAlpha : 0.97, lc: po.rimC || 'mute', w: po.rimW || 1.1,
        a: o.a != null ? o.a : 1, live: 0,
      });
    } else if (pillOpt && chosenBox && chosenBox.w > 0 && chosenBox.h > 0) {
      const padX = (typeof pillOpt === 'object' && pillOpt.padX != null) ? pillOpt.padX : 10;
      const padY = (typeof pillOpt === 'object' && pillOpt.padY != null) ? pillOpt.padY : 4;
      const pillAlpha = (typeof pillOpt === 'object' && pillOpt.fillAlpha != null) ? pillOpt.fillAlpha : 0.92;
      withReg(S, () => {
        rectSharp(S, chosenBox.x - padX, chosenBox.y - padY, chosenBox.w + padX * 2, chosenBox.h + padY * 2, {
          c: 'paper',
          fc: 'paper',
          fill: 'solid',
          fillAlpha: pillAlpha,
          w: 0,
          a: o.a != null ? o.a : 1,
        });
      });
    }

    const st = {
      size,
      c: o.c || 'ink',
      a: o.a != null ? o.a : 1,
      anchor,
      preserveCase: o.preserveCase !== false,
      font: o.font || 'num',
      id: o.id,
    };
    let drawnBox = chosenBox;
    if (isMath && typeof S.math === 'function') {
      S.math(chosenX, chosenY, str, st);
    } else if (typeof S.label === 'function') {
      const rb = S.label(chosenX, chosenY, str, st);
      if (rb && rb.w > 0) drawnBox = rb;
    }

    if (occ && !o.allowOverlap) {
      occ.labels.push({ text: str, box: drawnBox });
    }
    return drawnBox;
  }

  /** Sharp rectilinear rectangle without triggering engine frameRect boxedText checks. */
  function rectSharp(S, x, y, width, height, st) {
    const s = st || {};
    const pts = [
      [x, y],
      [x + width, y],
      [x + width, y + height],
      [x, y + height],
    ];
    S.poly(pts, Object.assign({}, s, {
      sharp: true,
      wobble: s.wobble != null ? s.wobble : 0,
      off: false,
      reg: true,
    }));
    if (s.w && s.w > 0) {
      reserveBox(S, { x, y, w: width, h: height });
    }
  }

  function fmt(v, dec) {
    const n = Number(v);
    if (!Number.isFinite(n)) return String(v);
    const d = dec != null ? dec : 2;
    const eps = 0.5 * Math.pow(10, -d);
    const s = Math.abs(n) < eps ? (0).toFixed(d) : Math.abs(n).toFixed(d);
    return (n <= -eps ? '\u2212' : '') + s;
  }

  function drawTextSlot(S, x, y, strOrMath, opts) {
    return label(S, strOrMath, [x, y], opts);
  }

  // ---------- 1. dataPoint ----------
  function dataPoint(S, x, y, opts) {
    const o = opts || {};
    const sc = Number(o.scale) || 1;
    const r = (o.r != null ? o.r : 7) / sc;
    const c = o.c || 'c1';
    const a = o.a != null ? o.a : 1;
    withReg(S, () => {
      // Fix Sol P1 #1: open: true must use fill: 'solid', fc: 'paper' (never fill: 'paper')
      S.dot(x, y, r, {
        c: o.open ? (o.ringC || c) : (o.ringC || 'ink'),
        fc: o.open ? 'paper' : c,
        fill: 'solid',
        w: w(S, o.ringW || 'fine', sc),
        a,
        live: o.live,
      });
      if (o.selected) {
        const sr = (o.selectR != null ? o.selectR : 16) / sc;
        S.circle(x, y, sr, {
          c: o.selectC || 'c3',
          fill: null,
          w: w(S, o.selectW || 'guide', sc),
          overshoot: 0,
          wobble: 0,
          off: false,
          reg: true,
          a,
        });
      }
      if (o.label != null) {
        drawTextSlot(S, x + (o.labelDx != null ? o.labelDx : 0), y + (o.labelDy != null ? o.labelDy : -(r + 24)), o.label, {
          size: o.size || 34,
          c: o.labelC || c,
          anchor: o.anchor || 'middle',
          mute: o.mute,
          a,
        });
      }
    });
    const boxR = o.selected ? (o.selectR || 16) : r;
    const box = { x: x - boxR, y: y - boxR, w: boxR * 2, h: boxR * 2 };
    reserveBox(S, box);
    return { cx: x, cy: y, r: boxR, box };
  }

  // ---------- 2. axisPro ----------
  function axisPro(S, cfg) {
    const c = cfg || {};
    const x = c.x || 0;
    const y = c.y || 0;
    const width = c.w != null ? c.w : 400;
    const height = c.h != null ? c.h : 260;
    const xr = c.xr || [0, 1];
    const yr = c.yr || [0, 1];
    const sc = Number(c.scale) || 1;
    const col = c.c || 'ink';
    const a = c.a != null ? c.a : 1;
    const drawY = c.drawY !== false && height > 0;
    const drawX = c.drawX !== false && width > 0;

    // Guard Sol P2 #8: zero-span axis range maps safely to midpoint
    const spanX = xr[1] - xr[0];
    const spanY = yr[1] - yr[0];
    const zeroX = Math.abs(spanX) < 1e-9;
    const zeroY = Math.abs(spanY) < 1e-9;
    const px = (xv) => (zeroX ? x + width * 0.5 : x + ((xv - xr[0]) / spanX) * width);
    const py = (yv) => (zeroY ? y + height * 0.5 : y + height - ((yv - yr[0]) / spanY) * height);

    const tickSize = Math.max(34, c.tickSize || 34);
    const xt = zeroX ? [xr[0]] : (Array.isArray(c.xt) ? c.xt : []);
    const yt = zeroY ? [yr[0]] : (Array.isArray(c.yt) ? c.yt : []);
    const xMinor = zeroX ? [] : (Array.isArray(c.xMinor) ? c.xMinor : []);
    const yMinor = zeroY ? [] : (Array.isArray(c.yMinor) ? c.yMinor : []);

    withReg(S, () => {
      const axisY = c.xAxisAt != null ? py(c.xAxisAt) : y + height;
      const axisX = c.yAxisAt != null ? px(c.yAxisAt) : x;
      const wGuide = w(S, c.axisW || 'guide', sc);
      const wFine = w(S, 'fine', sc);
      const wHair = w(S, 'hair', sc);

      if (c.grid) {
        for (const xv of xt) {
          const tx = px(xv);
          S.line(tx, y, tx, y + height, { c: 'mute', w: wHair, a: a * 0.28, wobble: 0, reg: true });
        }
        if (drawY) {
          for (const yv of yt) {
            const ty = py(yv);
            S.line(x, ty, x + width, ty, { c: 'mute', w: wHair, a: a * 0.28, wobble: 0, reg: true });
          }
        }
      }

      if (drawX) {
        S.line(x, axisY, x + width, axisY, { c: col, w: wGuide, a, wobble: 0, reg: true });
        reserveLine(S, x, axisY, x + width, axisY);
        for (const xv of xMinor) {
          const tx = px(xv);
          S.line(tx, axisY - 4, tx, axisY + 5, { c: 'mute', w: wHair, a: a * 0.65, wobble: 0, reg: true });
        }
        for (let i = 0; i < xt.length; i++) {
          const xv = xt[i];
          const tx = px(xv);
          S.line(tx, axisY - 7, tx, axisY + 9, { c: col, w: wFine, a, wobble: 0, reg: true });
          const txt = c.xFmt ? c.xFmt(xv, i) : String(xv);
          drawTextSlot(S, tx, axisY + (c.xTickGap || 28), txt, {
            size: tickSize,
            c: c.tickC || 'mute',
            font: 'num',
            anchor: 'middle',
            mute: c.mute,
            a,
            prefer: 'bottom',
          });
        }
        if (c.xl) {
          const xlPos = c.xlAtEnd
            ? [x + width + (c.xlEndGap != null ? c.xlEndGap : 22), axisY]
            : [x + width * 0.5, axisY + (c.xlOffset || 66)];
          drawTextSlot(S, xlPos[0], xlPos[1], c.xl, {
            size: Math.max(34, c.labelSize || tickSize),
            c: col,
            font: 'label',
            math: Boolean(c.xMath),
            anchor: c.xlAtEnd ? 'start' : 'middle',
            mute: c.mute,
            a,
            prefer: c.xlAtEnd ? 'right' : 'bottom',
          });
        }
      }

      if (drawY) {
        S.line(axisX, y + height, axisX, y, { c: col, w: wGuide, a, wobble: 0, reg: true });
        reserveLine(S, axisX, y + height, axisX, y);
        for (const yv of yMinor) {
          const ty = py(yv);
          S.line(axisX - 5, ty, axisX + 4, ty, { c: 'mute', w: wHair, a: a * 0.65, wobble: 0, reg: true });
        }
        for (let i = 0; i < yt.length; i++) {
          const yv = yt[i];
          const ty = py(yv);
          S.line(axisX - 9, ty, axisX + 7, ty, { c: col, w: wFine, a, wobble: 0, reg: true });
          const txt = c.yFmt ? c.yFmt(yv, i) : String(yv);
          drawTextSlot(S, axisX - (c.yTickGap || 16), ty, txt, {
            size: tickSize,
            c: c.tickC || 'mute',
            font: 'num',
            anchor: 'end',
            mute: c.mute,
            a,
            prefer: 'left',
          });
        }
        if (c.yl) {
          const ylPos = c.ylLeftOfAxis
            ? [axisX - (c.ylLeftGap != null ? c.ylLeftGap : 58), y + height * 0.5]
            : [axisX + (c.ylDx || 0), y - (c.ylDy || 28)];
          drawTextSlot(S, ylPos[0], ylPos[1], c.yl, {
            size: Math.max(34, c.labelSize || tickSize),
            c: col,
            font: 'label',
            math: Boolean(c.yMath),
            anchor: c.ylLeftOfAxis ? 'end' : (c.ylAnchor || 'middle'),
            mute: c.mute,
            a,
            prefer: c.ylLeftOfAxis ? 'left' : 'top',
          });
        }
      }
    });

    return {
      x, y, w: width, h: height, xr, yr, px, py,
      curve(fn, st, domain, steps) {
        const s = st || {};
        const d0 = (domain && domain[0] != null) ? domain[0] : xr[0];
        const d1 = (domain && domain[1] != null) ? domain[1] : xr[1];
        const n = steps || 72;
        const pts = [];
        for (let i = 0; i <= n; i++) {
          const xv = mixNum(d0, d1, i / n);
          const yv = fn(xv);
          if (Number.isFinite(yv)) pts.push([px(xv), py(yv)]);
        }
        if (pts.length >= 2) {
          withReg(S, () => {
            S.path(pts, Object.assign({}, s, {
              w: w(S, s.w || 'mark', sc),
              wobble: 0,
              off: false,
              reg: true,
            }));
          });
        }
        return pts;
      },
      area(fn, st, domain, baseY, steps) {
        const s = st || {};
        const d0 = (domain && domain[0] != null) ? domain[0] : xr[0];
        const d1 = (domain && domain[1] != null) ? domain[1] : xr[1];
        const yb = baseY != null ? baseY : yr[0];
        const n = steps || 64;
        const pts = [[px(d0), py(yb)]];
        for (let i = 0; i <= n; i++) {
          const xv = mixNum(d0, d1, i / n);
          const yv = fn(xv);
          pts.push([px(xv), py(Number.isFinite(yv) ? yv : yb)]);
        }
        pts.push([px(d1), py(yb)]);
        withReg(S, () => {
          S.poly(pts, Object.assign({}, s, {
            w: s.w != null ? w(S, s.w, sc) : 0,
            fill: s.fill || 'tone2',
            wobble: 0,
            sharp: Boolean(s.sharp),
            off: false,
            reg: true,
          }));
        });
        return pts;
      },
      hline(yv, st) {
        const sy = py(yv);
        const s = st || {};
        withReg(S, () => {
          S.line(x, sy, x + width, sy, Object.assign({}, s, {
            w: w(S, s.w || 'fine', sc),
            wobble: 0,
            reg: true,
          }));
        });
      },
      vline(xv, st) {
        const sx = px(xv);
        const s = st || {};
        withReg(S, () => {
          S.line(sx, y, sx, y + height, Object.assign({}, s, {
            w: w(S, s.w || 'fine', sc),
            wobble: 0,
            reg: true,
          }));
        });
      },
    };
  }

  // ---------- 3. dimLine ----------
  function dimLineLegacy(S, x1, y1, x2, y2, opts) {
    const o = opts || {};
    const sc = Number(o.scale) || 1;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) return { x: x1, y: y1, w: 0, h: 0 };
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    const cap = (o.cap != null ? o.cap : 9) / sc;
    const c = o.c || 'ink';
    const a = o.a != null ? o.a : 1;
    const sw = w(S, o.w || 'fine', sc);
    const gap = (o.gap != null ? o.gap : 26) / sc;
    const side = o.side === 'right' || o.side === 'below' ? 1 : -1;

    withReg(S, () => {
      S.line(x1, y1, x2, y2, { c, w: sw, a, dash: o.dash, wobble: 0, reg: true });
      S.line(x1 - nx * cap, y1 - ny * cap, x1 + nx * cap, y1 + ny * cap, { c, w: sw, a, wobble: 0, reg: true });
      S.line(x2 - nx * cap, y2 - ny * cap, x2 + nx * cap, y2 + ny * cap, { c, w: sw, a, wobble: 0, reg: true });
      reserveLine(S, x1, y1, x2, y2);
      if (o.ticks) {
        const tw = (o.tickR != null ? o.tickR : 5) / sc;
        S.line(x1 - (ux + nx) * tw, y1 - (uy + ny) * tw, x1 + (ux + nx) * tw, y1 + (uy + ny) * tw, { c, w: sw, a, wobble: 0, reg: true });
        S.line(x2 - (ux + nx) * tw, y2 - (uy + ny) * tw, x2 + (ux + nx) * tw, y2 + (uy + ny) * tw, { c, w: sw, a, wobble: 0, reg: true });
      }
      if (o.label != null) {
        const mx = (x1 + x2) * 0.5 + nx * gap * side;
        const my = (y1 + y2) * 0.5 + ny * gap * side;
        drawTextSlot(S, mx, my, o.label, {
          size: o.size || 34,
          c: o.labelC || c,
          font: o.font || 'num',
          math: o.math,
          anchor: o.anchor || 'middle',
          mute: o.mute,
          a,
          avoidObstacles: true,
        });
      }
    });
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2), maxY = Math.max(y1, y2);
    return { x: minX - cap, y: minY - cap, w: maxX - minX + cap * 2, h: maxY - minY + cap * 2 };
  }

  // ---------- 4. scaleBar ----------
  function scaleBarLegacy(S, x, y, lenPx, labelText, opts) {
    const o = opts || {};
    const sc = Number(o.scale) || 1;
    const c = o.c || 'ink';
    const a = o.a != null ? o.a : 1;
    const sw = w(S, o.w || 'guide', sc);
    const tick = (o.tick != null ? o.tick : 8) / sc;
    withReg(S, () => {
      if (o.backdrop) {
        knockout(S, { x: x - 12, y: y - 36, w: lenPx + 24, h: 56 }, { a: a * 0.9, pad: 4 });
      }
      S.line(x, y, x + lenPx, y, { c, w: sw, a, wobble: 0, reg: true });
      S.line(x, y - tick, x, y + tick, { c, w: w(S, 'fine', sc), a, wobble: 0, reg: true });
      S.line(x + lenPx, y - tick, x + lenPx, y + tick, { c, w: w(S, 'fine', sc), a, wobble: 0, reg: true });
      reserveLine(S, x, y, x + lenPx, y);
      if (labelText != null) {
        drawTextSlot(S, x + lenPx * 0.5, y + (o.labelDy != null ? o.labelDy : -24), labelText, {
          size: o.size || 34,
          c,
          font: 'num',
          anchor: 'middle',
          mute: o.mute,
          a,
        });
      }
    });
    return { x, y: y - tick, w: lenPx, h: tick * 2 };
  }

  // ---------- 5. brace ----------
  function brace(S, x1, y1, x2, y2, opts) {
    const o = opts || {};
    const sc = Number(o.scale) || 1;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const span = Math.hypot(dx, dy);
    if (span < 4) return { apex: [x1, y1], box: { x: x1, y: y1, w: 0, h: 0 } };
    const ux = dx / span;
    const uy = dy / span;
    let nx = -uy;
    let ny = ux;
    if (o.dir === 'up' && ny > 0) { nx = -nx; ny = -ny; }
    if (o.dir === 'down' && ny < 0) { nx = -nx; ny = -ny; }
    if (o.dir === 'left' && nx > 0) { nx = -nx; ny = -ny; }
    if (o.dir === 'right' && nx < 0) { nx = -nx; ny = -ny; }

    const d = o.depth != null ? o.depth : clamp(span * 0.08, 14, 34);
    const h = d * 0.5;
    const q = Math.min(d * 1.15, span * 0.22);
    const pt = (sPos, nPos) => [x1 + ux * sPos + nx * nPos, y1 + uy * sPos + ny * nPos];
    const bez = (p0, p1, p2, p3, n, out) => {
      for (let i = out.length ? 1 : 0; i <= n; i++) {
        const u = i / n, v = 1 - u;
        out.push([
          v * v * v * p0[0] + 3 * v * v * u * p1[0] + 3 * v * u * u * p2[0] + u * u * u * p3[0],
          v * v * v * p0[1] + 3 * v * v * u * p1[1] + 3 * v * u * u * p2[1] + u * u * u * p3[1],
        ]);
      }
    };
    const mid = span * 0.5;
    const pts = [];
    bez(pt(0, 0), pt(0, h), pt(q * 0.4, h), pt(q, h), 6, pts);
    bez(pt(q, h), pt(mid - q * 0.6, h), pt(mid - q * 0.2, h), pt(mid, d), 8, pts);
    bez(pt(mid, d), pt(mid + q * 0.2, h), pt(mid + q * 0.6, h), pt(span - q, h), 8, pts);
    bez(pt(span - q, h), pt(span - q * 0.4, h), pt(span, h), pt(span, 0), 6, pts);
    const apex = pt(mid, d);
    const c = o.c || 'ink';
    const a = o.a != null ? o.a : 1;

    withReg(S, () => {
      S.path(pts, {
        c,
        w: w(S, o.w || 'fine', sc),
        wobble: 0,
        off: false,
        reg: true,
        a,
      });
      if (o.label != null) {
        const lg = o.labelGap != null ? o.labelGap : 28;
        drawTextSlot(S, apex[0] + nx * lg, apex[1] + ny * lg, o.label, {
          size: o.size || 38,
          c: o.labelC || c,
          font: o.font || 'num',
          math: o.math,
          anchor: o.anchor || (Math.abs(nx) > 0.7 ? (nx > 0 ? 'start' : 'end') : 'middle'),
          mute: o.mute,
          a,
        });
      }
    });
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const minX = Math.min(...xs), minY = Math.min(...ys);
    const box = { x: minX, y: minY, w: Math.max(...xs) - minX, h: Math.max(...ys) - minY };
    reserveBox(S, box);
    return { apex, box };
  }

  // ---------- 6. pips ----------
  function pips(S, x, y, count, opts) {
    const o = opts || {};
    const sc = Number(o.scale) || 1;
    const n = Math.max(0, Math.round(Number(count) || 0));
    const max = o.max != null ? Math.max(n, Math.round(o.max)) : n;
    const cols = o.cols || 5;
    const r = (o.r != null ? o.r : 5) / sc;
    const step = (o.step != null ? o.step : r * 2.9);
    const groupGap = o.groupGap != null ? o.groupGap : r * 1.4;
    const c = o.c || 'c1';
    const a = o.a != null ? o.a : 1;
    const mode = o.kind || 'dot';

    let maxX = x, maxY = y;
    withReg(S, () => {
      for (let i = 0; i < max; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const px = x + col * step;
        const py = y + row * (step + (row > 0 && row % 2 === 0 ? groupGap * 0.25 : 0));
        const active = i < n;
        if (mode === 'tick') {
          S.line(px, py - r, px, py + r, {
            c: active ? c : 'mute',
            w: w(S, active ? 'guide' : 'hair', sc),
            a: a * (active ? 1 : 0.35),
            wobble: 0,
            reg: true,
          });
        } else if (isRiso(S)) {
          // V4 riso pip (crayon body + 4B rim), never a flat fill with a hairline; empty slots hollow.
          S.pip(px, py, r, { c: active ? c : 'mute', filled: active, a: a * (active ? 1 : 0.35), seed: 70 + i });
        } else {
          S.dot(px, py, r, {
            c: active ? 'ink' : 'mute',
            fc: active ? c : 'paper',
            fill: 'solid',
            w: w(S, 'hair', sc),
            a: a * (active ? 1 : 0.35),
          });
        }
        if (px + r > maxX) maxX = px + r;
        if (py + r > maxY) maxY = py + r;
      }
    });
    const box = { x: x - r, y: y - r, w: Math.max(r * 2, maxX - (x - r)), h: Math.max(r * 2, maxY - (y - r)), count: n };
    reserveBox(S, box);
    return box;
  }

  // ---------- 7. loupe ----------
  function loupe(S, src, dst, drawDetailFn, opts) {
    const o = opts || {};
    const sc = Number(o.scale) || 1;
    const c = o.c || 'c4';
    const a = o.a != null ? o.a : 1;
    const srcIsCircle = src && src.r != null && src.cx != null;
    const dstIsCircle = dst && dst.r != null && dst.cx != null;

    const sBox = srcIsCircle
      ? { x: src.cx - src.r, y: src.cy - src.r, w: src.r * 2, h: src.r * 2 }
      : { x: src.x, y: src.y, w: src.w, h: src.h };
    const dBox = dstIsCircle
      ? { x: dst.cx - dst.r, y: dst.cy - dst.r, w: dst.r * 2, h: dst.r * 2 }
      : { x: dst.x, y: dst.y, w: dst.w, h: dst.h };

    const sCx = sBox.x + sBox.w * 0.5;
    const sCy = sBox.y + sBox.h * 0.5;
    const dCx = dBox.x + dBox.w * 0.5;
    const dCy = dBox.y + dBox.h * 0.5;

    withReg(S, () => {
      if (srcIsCircle) {
        S.circle(src.cx, src.cy, src.r, {
          c, fill: null, w: w(S, o.srcW || 'fine', sc), dash: [8, 6],
          overshoot: 0, wobble: 0, off: false, reg: true, a,
        });
      } else {
        rectSharp(S, sBox.x, sBox.y, sBox.w, sBox.h, {
          c, fill: null, w: w(S, o.srcW || 'fine', sc), dash: [8, 6], a,
        });
      }

      // Edge-to-edge magnification frustum / leader lines (short direct connectors)
      if (o.leaders !== false) {
        if (!srcIsCircle && !dstIsCircle && dBox.x >= sBox.x + sBox.w - 4) {
          // Right-adjacent rectilinear zoom: connect top-right -> top-left, bot-right -> bot-left cleanly
          S.line(sBox.x + sBox.w, sBox.y, dBox.x, dBox.y, {
            c: o.leaderC || 'mute', w: w(S, 'hair', sc), dash: o.leaderDash || [7, 5], a: a * 0.78, wobble: 0, reg: true,
          });
          S.line(sBox.x + sBox.w, sBox.y + sBox.h, dBox.x, dBox.y + dBox.h, {
            c: o.leaderC || 'mute', w: w(S, 'hair', sc), dash: o.leaderDash || [7, 5], a: a * 0.78, wobble: 0, reg: true,
          });
        } else {
          const dx = dCx - sCx;
          const dy = dCy - sCy;
          const dist = Math.hypot(dx, dy) || 1;
          const ux = dx / dist;
          const uy = dy / dist;
          const nx = -uy;
          const ny = ux;
          const sr = srcIsCircle ? src.r : Math.min(sBox.w, sBox.h) * 0.45;
          const dr = dstIsCircle ? dst.r : Math.min(dBox.w, dBox.h) * 0.48;
          if (dist > sr + dr * 0.5) {
            for (const sgn of [-1, 1]) {
              const sx = sCx + nx * sr * 0.72 * sgn + ux * sr * 0.45;
              const sy = sCy + ny * sr * 0.72 * sgn + uy * sr * 0.45;
              const ex = dCx + nx * dr * 0.76 * sgn - ux * dr * 0.45;
              const ey = dCy + ny * dr * 0.76 * sgn - uy * dr * 0.45;
              S.line(sx, sy, ex, ey, {
                c: o.leaderC || 'mute', w: w(S, 'hair', sc), dash: o.leaderDash || [7, 5], a: a * 0.78, wobble: 0, reg: true,
              });
            }
          }
        }
      }

      knockout(S, dBox, { pad: 12, a });
      if (dstIsCircle) {
        S.circle(dst.cx, dst.cy, dst.r, {
          c: 'paper', fc: 'paper', fill: 'solid', fillAlpha: 1, w: 0,
          overshoot: 0, wobble: 0, off: false, reg: true, a,
        });
      } else {
        rectSharp(S, dBox.x, dBox.y, dBox.w, dBox.h, {
          c: 'paper', fc: 'paper', fill: 'solid', fillAlpha: 1, w: 0, a,
        });
      }

      if (typeof drawDetailFn === 'function') {
        S.clip(dBox, () => {
          withReg(S, () => drawDetailFn(S, dBox));
        });
      }

      if (dstIsCircle) {
        S.circle(dst.cx, dst.cy, dst.r, {
          c, fill: null, w: w(S, o.dstW || 'guide', sc),
          overshoot: 0, wobble: 0, off: false, reg: true, a,
        });
      } else {
        rectSharp(S, dBox.x, dBox.y, dBox.w, dBox.h, {
          c, fill: null, w: w(S, o.dstW || 'guide', sc), a,
        });
      }
      reserveBox(S, dBox);

      if (o.label != null) {
        drawTextSlot(S, dBox.x + dBox.w * 0.5, dBox.y - 26, o.label, {
          size: o.size || 34, c, font: 'num', anchor: 'middle', mute: o.mute, a, prefer: 'top',
        });
      }
    });

    return { src: sBox, dst: dBox };
  }

  // ---------- 8. vector ----------
  function vector(S, x1, y1, x2, y2, opts) {
    const o = opts || {};
    const sc = Number(o.scale) || 1;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const c = o.c || 'c1';
    const a = o.a != null ? o.a : 1;
    const sw = w(S, o.w || 'mark', sc);
    let projPt = null;

    withReg(S, () => {
      if (len < 2) {
        S.dot(x1, y1, Math.max(3, sw), { c, fc: c, fill: 'solid', a });
        return;
      }
      const ux = dx / len;
      const uy = dy / len;

      if (o.projectOnto) {
        const pr = o.projectOnto;
        let ax, ay, bx, by;
        if (pr.x1 != null && pr.x2 != null) {
          ax = pr.x1; ay = pr.y1; bx = pr.x2; by = pr.y2;
        } else if (Array.isArray(pr)) {
          ax = x1; ay = y1; bx = x1 + pr[0]; by = y1 + pr[1];
        } else {
          ax = x1; ay = y1; bx = pr.x != null ? pr.x : x1 + 1; by = pr.y != null ? pr.y : y1;
        }
        const vx = bx - ax;
        const vy = by - ay;
        const vLen2 = vx * vx + vy * vy;
        if (vLen2 > 1e-6) {
          const scalar = ((x2 - x1) * vx + (y2 - y1) * vy) / vLen2;
          const fx = x1 + scalar * vx;
          const fy = y1 + scalar * vy;
          projPt = [fx, fy];
          const pCol = pr.c || c;
          S.line(x2, y2, fx, fy, {
            c: pr.dropC || 'mute', w: w(S, 'hair', sc), dash: [7, 5], a: a * 0.78, wobble: 0, reg: true,
          });
          S.line(x1, y1, fx, fy, {
            c: pCol, w: w(S, pr.w || 'guide', sc), a: a * 0.85, wobble: 0, reg: true,
          });
          if (isRiso(S)) S.pip(fx, fy, 6 / sc, { c: pCol, a });   // riso foot pip, never a flat hairline dot
          else S.dot(fx, fy, 4 / sc, { c: 'ink', fc: pCol, fill: 'solid', w: w(S, 'hair', sc), a });
          if (pr.dim) {
            const dOff = pr.dimOffset != null ? pr.dimOffset : 20;
            const pLen = Math.hypot(vx, vy) || 1;
            const pnx = -vy / pLen;
            const pny = vx / pLen;
            dimLine(S, x1 + pnx * dOff, y1 + pny * dOff, fx + pnx * dOff, fy + pny * dOff, {
              c: pCol,
              label: pr.label,
              size: pr.size || 34,
              gap: pr.dimGap != null ? pr.dimGap : 28,
              side: pr.dimSide || 'left',
              mute: o.mute,
              scale: sc,
              a,
            });
          }
        }
      }

      const headLen = clamp(sw * 3.1, 10 / sc, Math.min(22 / sc, len * 0.45));
      const headSpread = headLen * 0.52;
      const sx2 = x2 - ux * headLen * 0.65;
      const sy2 = y2 - uy * headLen * 0.65;
      S.line(x1, y1, sx2, sy2, {
        c, w: sw, dash: o.dash, a, wobble: 0, reg: true,
      });
      reserveLine(S, x1, y1, x2, y2);

      const leftWing = [x2 - ux * headLen - uy * headSpread, y2 - uy * headLen + ux * headSpread];
      const rightWing = [x2 - ux * headLen + uy * headSpread, y2 - uy * headLen - ux * headSpread];
      if (o.openHead) {
        S.path([leftWing, [x2, y2], rightWing], { c, w: sw, a, wobble: 0, reg: true });
      } else {
        const notch = [x2 - ux * headLen * 0.78, y2 - uy * headLen * 0.78];
        S.poly([leftWing, [x2, y2], rightWing, notch], {
          sharp: true, c, fc: c, fill: 'solid', fillAlpha: 1, w: 0, wobble: 0, off: false, reg: true, a,
        });
      }

      if (o.label != null) {
        const lx = x2 + ux * (o.labelGap || 24) + (o.labelDx || 0);
        const ly = y2 + uy * (o.labelGap || 24) + (o.labelDy || 0);
        drawTextSlot(S, lx, ly, o.label, {
          size: o.size || 36,
          c: o.labelC || c,
          font: o.font || 'label',
          math: o.math,
          anchor: o.anchor || 'middle',
          mute: o.mute,
          a,
          avoidObstacles: true,
        });
      }
    });

    return {
      x1, y1, x2, y2,
      a: [x1, y1],
      b: [x2, y2],
      from: [x1, y1],
      to: [x2, y2],
      tip: [x2, y2],
      proj: projPt,
      box: { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(dx), h: Math.abs(dy) },
    };
  }

  // ---------- 9. quiver ----------
  function quiver(S, box, fieldFn, opts) {
    const o = opts || {};
    const sc = Number(o.scale) || 1;
    const nx = Math.max(2, o.cols || 9);
    const ny = Math.max(2, o.rows || 7);
    const cw = box.w / nx;
    const ch = box.h / ny;
    const maxLen = Math.min(cw, ch) * (o.maxFrac != null ? o.maxFrac : 0.8);
    const c = o.c || 'mute';
    const a = o.a != null ? o.a : (isDark(S) ? 0.55 : 0.52);
    const sw = w(S, o.w || 'hair', sc);

    let maxMag = 0;
    const samples = [];
    for (let r = 0; r < ny; r++) {
      for (let col = 0; col < nx; col++) {
        const sx = box.x + (col + 0.5) * cw;
        const sy = box.y + (r + 0.5) * ch;
        const u = (col + 0.5) / nx;
        const v = (r + 0.5) / ny;
        const vec = fieldFn(u, v, sx, sy);
        if (!vec) continue;
        const vx = Array.isArray(vec) ? vec[0] : vec.vx;
        const vy = Array.isArray(vec) ? vec[1] : vec.vy;
        const mag = Math.hypot(vx, vy);
        if (mag > maxMag) maxMag = mag;
        samples.push({ sx, sy, vx, vy, mag, col: (vec && vec.c) || c });
      }
    }
    const normMax = o.maxSpeed || maxMag || 1;

    withReg(S, () => {
      for (const s of samples) {
        if (s.mag < 1e-6) continue;
        const len = Math.min(maxLen, maxLen * (s.mag / normMax));
        if (len < 3) continue;
        const ux = s.vx / s.mag;
        const uy = s.vy / s.mag;
        const x0 = s.sx - ux * len * 0.45;
        const y0 = s.sy - uy * len * 0.45;
        const x1 = s.sx + ux * len * 0.55;
        const y1 = s.sy + uy * len * 0.55;
        const hl = Math.min(len * 0.42, 6.5 / sc);
        const hs = hl * 0.58;
        S.line(x0, y0, x1, y1, { c: s.col, w: sw, a, wobble: 0, reg: true });
        S.path([
          [x1 - ux * hl - uy * hs, y1 - uy * hl + ux * hs],
          [x1, y1],
          [x1 - ux * hl + uy * hs, y1 - uy * hl - ux * hs],
        ], { c: s.col, w: sw, a, wobble: 0, reg: true });
      }
    });
    return { count: samples.length, box };
  }

  // ---------- 10. fixedPoint ----------
  function fixedPoint(S, x, y, kind, opts) {
    const o = opts || {};
    const sc = Number(o.scale) || 1;
    const r = (o.r != null ? o.r : 8) / sc;
    const c = o.c || (kind === 'stable' ? 'c1' : kind === 'saddle' ? 'c4' : 'c2');
    const a = o.a != null ? o.a : 1;
    const k = kind || 'stable';

    withReg(S, () => {
      S.circle(x, y, r * 1.55, {
        c: o.haloC || c, fill: null, w: w(S, 'hair', sc), a: a * 0.72,
        overshoot: 0, wobble: 0, off: false, reg: true,
      });

      if (k === 'stable') {
        S.dot(x, y, r, { c: 'ink', fc: c, fill: 'solid', w: w(S, 'fine', sc), a });
      } else if (k === 'unstable') {
        S.dot(x, y, r, { c, fc: 'paper', fill: 'solid', w: w(S, 'guide', sc), a });
      } else {
        S.dot(x, y, r, { c, fc: 'paper', fill: 'solid', w: w(S, 'fine', sc), a });
        const semi = [];
        for (let i = 0; i <= 14; i++) {
          const th = -Math.PI * 0.5 + (Math.PI * i) / 14;
          semi.push([x + r * Math.cos(th), y + r * Math.sin(th)]);
        }
        S.poly(semi, { c, fc: c, fill: 'solid', fillAlpha: 1, w: 0, sharp: false, wobble: 0, off: false, reg: true, a });
        S.circle(x, y, r, { c, fill: null, w: w(S, 'fine', sc), overshoot: 0, wobble: 0, off: false, reg: true, a });
      }

      if (o.label != null) {
        drawTextSlot(S, x + (o.labelDx || 0), y + (o.labelDy != null ? o.labelDy : -(r * 1.8 + 22)), o.label, {
          size: o.size || 34, c: o.labelC || c, font: o.font || 'label',
          math: o.math, anchor: o.anchor || 'middle', mute: o.mute, a,
        });
      }
    });
    reserveBox(S, { x: x - r * 1.6, y: y - r * 1.6, w: r * 3.2, h: r * 3.2 });
    return { cx: x, cy: y, r: r * 1.55, kind: k };
  }

  // ---------- 11. leader ----------
  // V5 (W1-B, option A "paper pill · 4B pencil"): 4 px pencil shaft on a paper halo, crayon pip anchor,
  // paper-pill label rimmed in the leader colour; the shaft lands square on the middle of the pill's facing side
  // (opts.knockout / knockoutPill; on by default on riso stages, `knockout: false` turns it off).
  // Robust bounds: the label box (plus its pill) always stays inside `within` (opts.within, else the frame
  // occupancy within) with a 12 px margin, clear of the target by `minLen` (40 px) and of earlier labels.
  // When the requested spot is out of bounds, or the shaft would cross the text, the label is moved to the
  // nearest legal spot and the shaft is re-routed to end on the label box's nearest point: by convexity it
  // can then never cross the text.
  function targetGeom(t) {
    if (Array.isArray(t)) return { kind: 'pt', cx: t[0], cy: t[1], box: { x: t[0], y: t[1], w: 0, h: 0 } };
    if (t.w != null && t.h != null) {
      return { kind: 'box', b: t, cx: t.x + t.w * 0.5, cy: t.y + t.h * 0.5, box: { x: t.x, y: t.y, w: t.w, h: t.h } };
    }
    if (t.r != null) {
      return { kind: 'circle', cx: t.cx, cy: t.cy, r: t.r, box: { x: t.cx - t.r, y: t.cy - t.r, w: t.r * 2, h: t.r * 2 } };
    }
    const cx = t.cx != null ? t.cx : t.x;
    const cy = t.cy != null ? t.cy : t.y;
    return { kind: 'pt', cx, cy, box: { x: cx, y: cy, w: 0, h: 0 } };
  }

  /** Point on the target's outline in the direction of (lx, ly). */
  function targetEdge(g, lx, ly) {
    if (g.kind === 'box') {
      const b = g.b;
      const dx = lx - g.cx;
      const dy = ly - g.cy;
      if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return [g.cx, b.y];
      const tx = Math.abs(dx) > 1e-6 ? (b.w * 0.5) / Math.abs(dx) : Infinity;
      const ty = Math.abs(dy) > 1e-6 ? (b.h * 0.5) / Math.abs(dy) : Infinity;
      const tEdge = Math.min(tx, ty);
      return [g.cx + dx * tEdge, g.cy + dy * tEdge];
    }
    if (g.kind === 'circle') {
      const d = Math.hypot(lx - g.cx, ly - g.cy) || 1;
      return [g.cx + ((lx - g.cx) / d) * g.r, g.cy + ((ly - g.cy) / d) * g.r];
    }
    return [g.cx, g.cy];
  }

  function polyHitsBox(pts, b) {
    for (let i = 1; i < pts.length; i++) {
      if (segHitsBox(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], b)) return true;
    }
    return false;
  }

  function leader(S, targetBoxOrPt, labelPos, opts) {
    const o = opts || {};
    const sc = Number(o.scale) || 1;
    const c = o.c || 'ink';
    const a = o.a != null ? o.a : 1;
    const v4 = isRiso(S);
    // V5 weight: a confident 4 px pencil line (not a hairline) so coloured leaders read at slide distance.
    const sw = w(S, o.w != null ? o.w : (v4 ? 4 : 'fine'), sc);
    const lx = Array.isArray(labelPos) ? labelPos[0] : labelPos.x;
    const ly = Array.isArray(labelPos) ? labelPos[1] : labelPos.y;
    const muted = isMuted(S, o);
    const font = o.font || 'label';
    const frac = o.draw != null ? clamp(o.draw, 0, 1) : 1;
    const tg = targetGeom(targetBoxOrPt);
    const lblSize = Math.max(34, Number(o.size) || 34);
    const isMath = Boolean(o.math || (o.label != null && String(o.label).indexOf('\\') !== -1));
    const knockRaw = o.knockoutPill != null ? o.knockoutPill : o.knockout;
    const knock = knockRaw != null ? knockRaw : v4;
    const occ = ensureOcc(S);
    const W = o.within || (occ && occ.within) || DEFAULT_WITHIN;
    const padX = knock ? 14 : 6;
    const padY = knock ? 6 : 4;
    const land = o.landing != null ? o.landing : 26;
    const MG = 12;

    const pillOf = (b) => ({ x: b.x - padX, y: b.y - padY, w: b.w + padX * 2, h: b.h + padY * 2 });
    // Aligned route: the shaft always lands square on the pill at the middle of its facing side, through a short
    // straight landing run (horizontal into a side, vertical into the top/bottom). Elbows are orthogonal.
    const route = (b) => {
      const P = pillOf(b);
      const mx = b.x + b.w * 0.5;
      const my = b.y + b.h * 0.5;
      const side = tg.cx < P.x - land ? -1 : tg.cx > P.x + P.w + land ? 1 : 0;
      if (side !== 0) {
        const E = [side < 0 ? P.x : P.x + P.w, my];
        const L = [E[0] + side * land, my];
        const halfH = tg.kind === 'box' ? tg.b.h * 0.5 : tg.kind === 'circle' ? tg.r : 0;
        if (o.elbow === 'vert' && Math.abs(my - tg.cy) > halfH + 12) {
          const s = targetEdge(tg, tg.cx, my);
          return [s, [s[0], my], E];
        }
        if (o.elbow === 'horiz' || o.elbow === 'vert') {
          const s = targetEdge(tg, L[0], tg.cy);
          if (Math.abs(s[1] - my) < 2) return [s, E];
          return [s, [L[0], s[1]], L, E];
        }
        const s = targetEdge(tg, L[0], L[1]);
        if (Math.abs(s[1] - my) < 3) return [s, E];
        return [s, L, E];
      }
      // Target above / below the pill: a straight vertical drop when the target sits over the pill's span,
      // else a diagonal into a short vertical landing at the pill's middle.
      const vs = tg.cy < b.y + b.h * 0.5 ? -1 : 1;
      const ey = vs < 0 ? P.y : P.y + P.h;
      const inset = Math.min(P.w * 0.5, 22);
      if (tg.cx >= P.x + inset && tg.cx <= P.x + P.w - inset) {
        return [targetEdge(tg, tg.cx, ey), [tg.cx, ey]];
      }
      const E = [mx, ey];
      const L = [mx, ey + vs * land * 0.8];
      const s = targetEdge(tg, L[0], L[1]);
      if (Math.abs(s[0] - mx) < 3) return [s, E];
      return [s, L, E];
    };
    const routeOk = (b) => {
      const r = route(b);
      if (polyHitsBox(r.slice(0, -1), growBox(pillOf(b), -1))) return false;
      let len = 0;
      for (let i = 1; i < r.length; i++) len += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]);
      return len >= 18;
    };

    let pts;
    let labelBox = null;
    let clamped = false;
    let rerouted = false;
    let lblX = lx;
    let lblY = ly;
    if (o.label != null && !muted) {
      const anchor = o.anchor || (lx >= tg.cx + 12 ? 'start' : lx <= tg.cx - 12 ? 'end' : 'middle');
      let lb = estimateTextBox(lx, ly, o.label, lblSize, anchor, isMath, S, font);
      const fits = (b) => {
        const p = pillOf(b);
        return p.x >= W.x + MG && p.y >= W.y + MG && p.x + p.w <= W.x + W.w - MG && p.y + p.h <= W.y + W.h - MG;
      };
      const clearOfTarget = (b) => !boxesOverlap(pillOf(b), tg.box, 6);
      if (!fits(lb) || !clearOfTarget(lb) || !routeOk(lb)) {
        clamped = !fits(lb);
        rerouted = true;
        const bw = lb.w + padX * 2;
        const bh = lb.h + padY * 2;
        const lo = [W.x + MG + bw * 0.5, W.y + MG + bh * 0.5];
        const hi = [Math.max(lo[0], W.x + W.w - MG - bw * 0.5), Math.max(lo[1], W.y + W.h - MG - bh * 0.5)];
        const want = [lb.x + lb.w * 0.5, lb.y + lb.h * 0.5];
        const tb = growBox(tg.box, o.minLen != null ? o.minLen : 40);
        const others = occ ? occ.labels.map((l) => l.box) : [];
        const at = (cx, cy) => ({ x: cx - lb.w * 0.5, y: cy - lb.h * 0.5, w: lb.w, h: lb.h });
        const ok = (cx, cy) => {
          if (cx < lo[0] - 1e-6 || cx > hi[0] + 1e-6 || cy < lo[1] - 1e-6 || cy > hi[1] + 1e-6) return false;
          const b = at(cx, cy);
          const P = pillOf(b);
          if (boxesOverlap(P, tb, 0)) return false;
          for (let i = 0; i < others.length; i++) if (boxesOverlap(P, others[i], 4)) return false;
          return routeOk(b);
        };
        const c0 = [clamp(want[0], lo[0], hi[0]), clamp(want[1], lo[1], hi[1])];
        let best = ok(c0[0], c0[1]) ? c0 : null;
        for (let rad = 12; !best && rad <= 760; rad += 12) {
          let bd = Infinity;
          const n = Math.max(12, Math.round(rad / 6));
          for (let k = 0; k < n; k++) {
            const ang = (k / n) * TAU;
            const cx = c0[0] + Math.cos(ang) * rad;
            const cy = c0[1] + Math.sin(ang) * rad;
            if (!ok(cx, cy)) continue;
            const d = Math.hypot(cx - want[0], cy - want[1]);
            if (d < bd) { bd = d; best = [cx, cy]; }
          }
        }
        if (!best) {
          best = c0;
          if (typeof S.issue === 'function') S.issue('leader-bounds', `No legal spot for leader label "${o.label}" inside within`);
        }
        lb = at(best[0], best[1]);
      }
      labelBox = lb;
      lblX = lb.x + lb.w * 0.5;
      lblY = lb.y + lb.h * 0.5;
      pts = route(lb);
    } else {
      pts = [targetEdge(tg, lx, ly), [lx, ly]];
    }
    const [sx, sy] = pts[0];
    const end = pts[pts.length - 1];

    if (frac > 0.01) {
      withReg(S, () => {
        // Paper halo under the shaft: the line reads cleanly where it crosses bodies or texture.
        if (v4 && o.halo !== false) {
          S.path(pts, { c: 'paper', w: sw + 5, a: a * 0.7, draw: frac, wobble: 0, off: false, reg: true });
        }
        S.path(pts, { c, w: sw, a, draw: frac, dash: o.dash, wobble: 0, off: false, reg: true });
        if (!v4) S.dot(sx, sy, 3 / sc, { c, fc: c, fill: 'solid', w: 0, a });
        for (let i = 1; i < pts.length; i++) reserveLine(S, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
      });
      // Anchor: a crayon pip on a paper ring so it reads cleanly on a body's rim. Small round targets (r <= 22)
      // are their own anchor, so they get no pip.
      if (v4 && o.pip !== false && !(tg.kind === 'circle' && tg.r <= 22)) {
        const pr = (o.pipR != null ? o.pipR : 7.5) / sc;
        S.pip(sx, sy, pr + 3.5 / sc, { c: 'paper', a });
        S.pip(sx, sy, pr, { c, a });
      }
    }
    withReg(S, () => {
      if (o.label != null && frac > 0.5) {
        const la = a * clamp((frac - 0.5) / 0.5, 0, 1);
        const pill = knock ? Object.assign({ padX, padY, rimC: c, rimW: 2 }, typeof knock === 'object' ? knock : {}) : undefined;
        drawTextSlot(S, lblX, lblY, o.label, {
          size: lblSize,
          c: o.labelC || (c === 'mute' ? 'ink' : c),
          font,
          math: o.math,
          anchor: 'middle',
          mute: o.mute,
          a: la,
          within: W,
          fixed: true,
          avoidObstacles: false,
          knockoutPill: pill,
        });
      }
    });
    return { start: [sx, sy], end, labelPos: [lblX, lblY], pts, labelBox, clamped, rerouted };
  }

  // ---------- 12. knockout ----------
  function knockoutLegacy(S, box, opts) {
    const o = opts || {};
    const pad = o.pad != null ? o.pad : 22;
    const a = o.a != null ? o.a : 1;
    const x = (box.x || 0) - pad;
    const y = (box.y || 0) - pad;
    const width = (box.w || 0) + pad * 2;
    const height = (box.h || 0) + pad * 2;

    const roundPts = (bx, by, bw, bh, r) => {
      const rr = Math.min(r, bw * 0.45, bh * 0.45);
      const pts = [];
      const arc = (cx, cy, a0, a1) => {
        for (let i = 0; i <= 4; i++) {
          const ang = mixNum(a0, a1, i / 4);
          pts.push([cx + rr * Math.cos(ang), cy + rr * Math.sin(ang)]);
        }
      };
      arc(bx + bw - rr, by + rr, -Math.PI * 0.5, 0);
      arc(bx + bw - rr, by + bh - rr, 0, Math.PI * 0.5);
      arc(bx + rr, by + bh - rr, Math.PI * 0.5, Math.PI);
      arc(bx + rr, by + rr, Math.PI, Math.PI * 1.5);
      return pts;
    };

    withReg(S, () => {
      const rOuter = o.r != null ? o.r : Math.min(28, Math.min(width, height) * 0.14);
      const layers = [
        [14, 0.36],
        [7, 0.66],
        [0, 0.96],
      ];
      for (const [ex, fa] of layers) {
        const pts = roundPts(x - ex, y - ex, width + ex * 2, height + ex * 2, rOuter + ex * 0.5);
        S.poly(pts, {
          c: 'paper', fc: 'paper', fill: 'solid', fillAlpha: fa, w: 0, wobble: 0, off: false, reg: true, a,
        });
      }
    });
    return { x, y, w: width, h: height };
  }

  /** Instrument-register blunt-T repression polyline. */
  function bluntArrowLegacy(S, pts, opts) {
    const o = opts || {};
    if (!pts || pts.length < 2) return;
    const sc = Number(o.scale) || 1;
    const c = o.c || 'ink';
    const a = o.a != null ? o.a : 1;
    const sw = w(S, o.w || 'fine', sc);
    const barHalf = (o.bar != null ? o.bar : 10) / sc;
    const pPrev = pts[pts.length - 2];
    const pEnd = pts[pts.length - 1];
    const dx = pEnd[0] - pPrev[0];
    const dy = pEnd[1] - pPrev[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    withReg(S, () => {
      S.path(pts, { c, w: sw, a, dash: o.dash, wobble: 0, reg: true });
      S.line(pEnd[0] - nx * barHalf, pEnd[1] - ny * barHalf, pEnd[0] + nx * barHalf, pEnd[1] + ny * barHalf, {
        c, w: w(S, o.barW || 'mark', sc), a, wobble: 0, reg: true,
      });
    });
  }

  // ---------- 13. marker (V3 §3.1 riso-native two-pass thin marker + subtle offset shadow) ----------
  function normalizeTargetBox(targetBox) {
    if (!targetBox) return null;
    if (targetBox.box) return targetBox.box;
    if (targetBox.w != null && targetBox.h != null && targetBox.x != null && targetBox.y != null) {
      return { x: targetBox.x, y: targetBox.y, w: targetBox.w, h: targetBox.h };
    }
    if (targetBox.cx != null && targetBox.cy != null) {
      const r = targetBox.r != null ? targetBox.r : 16;
      return { x: targetBox.cx - r, y: targetBox.cy - r, w: r * 2, h: r * 2 };
    }
    return null;
  }

  function roundedRectOutlinePts(bx, by, bw, bh, r) {
    const rr = Math.min(r, bw * 0.45, bh * 0.45);
    const pts = [];
    const arc = (cx, cy, a0, a1) => {
      for (let i = 0; i <= 4; i++) {
        const ang = mixNum(a0, a1, i / 4);
        pts.push([cx + rr * Math.cos(ang), cy + rr * Math.sin(ang)]);
      }
    };
    arc(bx + bw - rr, by + rr, -Math.PI * 0.5, 0);
    arc(bx + bw - rr, by + bh - rr, 0, Math.PI * 0.5);
    arc(bx + rr, by + bh - rr, Math.PI * 0.5, Math.PI);
    arc(bx + rr, by + rr, Math.PI, Math.PI * 1.5);
    return pts;
  }

  function markerLegacy(S, targetBox, opts) {
    const b = normalizeTargetBox(targetBox);
    if (!b) return null;
    const o = opts || {};
    const dark = isDark(S);
    const camSc = clamp(Number(S && S._cameraScale) || 1, 0.45, 2.5);
    const effSc = Math.max(0.05, (Number(o.scale) || 1) * camSc);
    const baseA = o.a != null ? clamp(o.a, 0, 1) : 1;
    const p = o.draw != null ? clamp(o.draw, 0, 1) : 1;
    if (baseA <= 0.002 || p <= 0.002) return null;

    const shortSide = Math.min(b.w, b.h);
    const kind = o.kind || (shortSide >= 120 ? 'corners' : 'box');
    const c = o.c || 'c3';
    const shadowC = o.shadowC || (dark ? 'c4' : 'ink');
    const shadowA = baseA * (dark ? 0.24 : 0.18);
    const mainA = baseA * 0.96;
    const shadowW = 2.5 / effSc;
    const mainW = (dark ? 2.5 : 2.25) / effSc;
    const shOff = 2.5 / effSc;
    const within = o.within || (S && S._microOcc && S._microOcc.within) || { x: 74, y: 74, w: 1772, h: 932 };

    if (kind === 'highlight') {
      withReg(S, () => {
        rectSharp(S, b.x - 10, b.y - 6, b.w + 20, b.h + 12, {
          c, fc: c, fill: 'solid', fillAlpha: 0.20 * p, w: 0, a: baseA, live: 0,
        });
      }, { live: 0 });
      return { kind, box: b };
    }

    const drawPasses = (passFn) => {
      const shSt = { c: shadowC, w: shadowW, a: shadowA, wobble: 0.35, off: false, reg: false, live: 0, fill: null, draw: p };
      const mnSt = { c, w: mainW, a: mainA, wobble: 0.35, off: false, reg: false, live: 0, fill: null, draw: p };
      passFn(shOff, shOff, shSt);
      passFn(0, 0, mnSt);
    };

    const run = () => {
      if (kind === 'corners') {
        const outset = o.outset != null ? o.outset : 9;
        const arm = clamp(0.18 * shortSide, 14, 34);
        const safeL = within.x + 6;
        const safeT = within.y + 6;
        const safeR = within.x + within.w - 6;
        const safeB = within.y + within.h - 6;
        const x0 = clamp(b.x - outset, safeL, safeR);
        const y0 = clamp(b.y - outset, safeT, safeB);
        const x1 = clamp(b.x + b.w + outset, safeL, safeR);
        const y1 = clamp(b.y + b.h + outset, safeT, safeB);
        const aX = Math.min(arm, (x1 - x0) * 0.42);
        const aY = Math.min(arm, (y1 - y0) * 0.42);
        drawPasses((dx, dy, st) => {
          S.path([[x0 + dx, y0 + aY + dy], [x0 + dx, y0 + dy], [x0 + aX + dx, y0 + dy]], st);
          S.path([[x1 - aX + dx, y0 + dy], [x1 + dx, y0 + dy], [x1 + dx, y0 + aY + dy]], st);
          S.path([[x1 + dx, y1 - aY + dy], [x1 + dx, y1 + dy], [x1 - aX + dx, y1 + dy]], st);
          S.path([[x0 + aX + dx, y1 + dy], [x0 + dx, y1 + dy], [x0 + dx, y1 - aY + dy]], st);
        });
      } else if (kind === 'box') {
        const outset = o.outset != null ? o.outset : 8;
        const rad = o.r != null ? o.r : 10;
        const safeL = within.x + 6;
        const safeT = within.y + 6;
        const safeR = within.x + within.w - 6;
        const safeB = within.y + within.h - 6;
        const x0 = clamp(b.x - outset, safeL, safeR);
        const y0 = clamp(b.y - outset, safeT, safeB);
        const x1 = clamp(b.x + b.w + outset, safeL, safeR);
        const y1 = clamp(b.y + b.h + outset, safeT, safeB);
        const basePts = roundedRectOutlinePts(x0, y0, Math.max(8, x1 - x0), Math.max(8, y1 - y0), rad);
        drawPasses((dx, dy, st) => {
          const pts = basePts.map(([px, py]) => [clamp(px + dx, safeL, safeR), clamp(py + dy, safeT, safeB)]);
          S.path(pts, Object.assign({}, st, { closed: true }));
        });
      } else if (kind === 'circle') {
        const margin = 10;
        const safeL = within.x + margin;
        const safeT = within.y + margin;
        const safeR = within.x + within.w - margin;
        const safeB = within.y + within.h - margin;
        const cx = clamp(b.x + b.w * 0.5, safeL, safeR);
        const cy = clamp(b.y + b.h * 0.5, safeT, safeB);
        const rx = Math.max(8, Math.min(b.w * 0.5 + 8, cx - safeL, safeR - cx));
        const ry = Math.max(8, Math.min(b.h * 0.5 + 8, cy - safeT, safeB - cy));
        const nSteps = 36;
        drawPasses((dx, dy, st) => {
          const pts = [];
          for (let si = 0; si <= nSteps + 2; si++) {
            const th = (2 * Math.PI * si) / nSteps;
            pts.push([
              clamp(cx + rx * Math.cos(th) + dx, safeL, safeR),
              clamp(cy + ry * Math.sin(th) + dy, safeT, safeB),
            ]);
          }
          S.path(pts, st);
        });
      } else if (kind === 'underline') {
        const uy = Math.min(within.y + within.h - 6, b.y + b.h + 8);
        drawPasses((dx, dy, st) => {
          S.line(b.x - 4 + dx, uy + dy, b.x + b.w + 4 + dx, uy + dy, st);
        });
      } else if (kind === 'bracket') {
        drawPasses((dx, dy, st) => {
          S.brace(b.x + dx, b.x + b.w + dx, b.y + b.h + 8 + dy, Object.assign({}, st, { dir: o.dir || 'down' }));
        });
      } else if (kind === 'tick') {
        const tx = b.x + b.w + 18;
        const ty = b.y + b.h * 0.5;
        drawPasses((dx, dy, st) => {
          S.path([[tx - 14 + dx, ty + dy], [tx - 3 + dx, ty + 12 + dy], [tx + 18 + dx, ty - 14 + dy]], st);
        });
      }
    };

    if (S && typeof S.g === 'function') {
      S.g({ reg: false, live: 0 }, run);
    } else {
      run();
    }
    return { kind, box: b };
  }

  // ---------- 14. cell (V3 §3.3 crisp signed numeric cell with polarity bar, zero halftone) ----------
  function cellLegacy(S, box, val, opts) {
    if (!box) return null;
    const o = opts || {};
    const dark = isDark(S);
    const a = o.a != null ? clamp(o.a, 0, 1) : 1;
    const v = Number(val);
    const isNum = Number.isFinite(v);
    const maxAbs = Math.max(1e-6, Number(o.maxAbs) || 1);
    const mag = isNum ? clamp(Math.abs(v) / maxAbs, 0, 1) : 0;
    const baseTok = o.baseC || (dark ? 'paper2' : 'paper');
    const posC = o.posC || 'c1';
    const negC = o.negC || 'c2';
    const signed = o.signed !== false;
    const barH = o.barH != null ? o.barH : 4.5;

    withReg(S, () => {
      // Solid opaque base fill (never halftone)
      rectSharp(S, box.x, box.y, box.w, box.h, {
        c: baseTok, fc: baseTok, fill: 'solid', fillAlpha: 1, w: 0, a,
      });

      // Signed flat tint (zero halftone behind digits)
      if (signed && isNum && Math.abs(v) > 1e-9) {
        const tintC = v > 0 ? posC : negC;
        const tintA = dark ? mixNum(0.14, 0.34, mag) : mixNum(0.10, 0.28, mag);
        rectSharp(S, box.x, box.y, box.w, box.h, {
          c: tintC, fc: tintC, fill: 'solid', fillAlpha: tintA, w: 0, a,
        });
      }

      // Geometric twin polarity bar: 4.5px inside bottom for +, top for -
      if (o.bar !== false && signed && isNum && Math.abs(v) > 1e-9) {
        const pad = Math.min(3, box.w * 0.05);
        const bw = Math.max(4, (box.w - pad * 2) * mag);
        const barY = v > 0 ? (box.y + box.h - barH - 2) : (box.y + 2);
        const barC = v > 0 ? posC : negC;
        rectSharp(S, box.x + pad, barY, bw, barH, {
          c: barC, fc: barC, fill: 'solid', fillAlpha: 0.92, w: 0, a,
        });
      }

      // Sharp registered border (does not reserveBox so interior digit stays centered)
      if (o.border !== false) {
        const bw = w(S, o.borderW || (o.active ? 'mark' : 'hair'), o.scale);
        const bc = o.borderC || (o.active ? 'c3' : 'ink');
        const ba = o.borderA != null ? o.borderA : (o.active ? 1 : (dark ? 0.55 : 0.45));
        S.poly([
          [box.x, box.y],
          [box.x + box.w, box.y],
          [box.x + box.w, box.y + box.h],
          [box.x, box.y + box.h],
        ], { sharp: true, c: bc, fill: null, w: bw, wobble: 0, off: false, reg: true, a: a * ba });
      }

      // Crisp ink digit (>= 34px)
      if (!isMuted(S, o) && o.showVal !== false && val != null) {
        let txt;
        if (o.text != null) txt = String(o.text);
        else if (typeof o.fmt === 'function') txt = String(o.fmt(v));
        else if (isNum) {
          txt = o.dec != null ? fmt(v, o.dec) : (Number.isInteger(v) ? (v < 0 ? '\u2212' + Math.abs(v) : String(v)) : fmt(v, 1));
        } else {
          txt = String(val);
        }
        const sz = Math.max(34, Number(o.size) || Math.min(44, Math.round(Math.min(box.w, box.h) * 0.46)));
        label(S, txt, [box.x + box.w * 0.5, box.y + box.h * 0.5], {
          size: sz,
          c: o.textC || 'ink',
          font: o.font || 'num',
          anchor: 'middle',
          preserveCase: true,
          a,
          mute: o.mute,
          fixed: true,
          avoidObstacles: false,
          allowOverlap: Boolean(o.allowOverlap),
        });
      }
    });

    return { box, val, cx: box.x + box.w * 0.5, cy: box.y + box.h * 0.5 };
  }

  // ---------- 15. layout (V3 §3.6 centered, safe-margin-clamped slot boxes) ----------
  const LAYOUT_PRESETS = {
    '1': [1],
    '1-1': [1, 1],
    '2-1': [2, 1],
    '1-2': [1, 2],
    '1-1-1': [1, 1, 1],
    'hero+read': [1.65, 1],
  };

  function layout(S, spec) {
    const o = typeof spec === 'string' ? { preset: spec } : (spec || {});
    const safe = Math.max(74, Number(S && S.look && S.look.safeMargin) || 110);
    const margin = o.margin != null ? Math.max(74, Number(o.margin)) : safe;
    const left = o.left != null ? Math.max(74, Number(o.left)) : margin;
    const right = o.right != null ? Math.max(74, Number(o.right)) : margin;
    const top = o.top != null ? Math.max(74, Number(o.top)) : margin;
    const bottom = o.bottom != null ? Math.max(74, Number(o.bottom)) : margin;
    const gap = o.gap != null ? Number(o.gap) : 56;

    const area = o.within
      ? {
          x: Math.max(74, o.within.x),
          y: Math.max(74, o.within.y),
          w: Math.min(1920 - 74, o.within.x + o.within.w) - Math.max(74, o.within.x),
          h: Math.min(1080 - 74, o.within.y + o.within.h) - Math.max(74, o.within.y),
        }
      : {
          x: left,
          y: top,
          w: Math.max(100, 1920 - left - right),
          h: Math.max(100, 1080 - top - bottom),
        };

    const presetName = o.preset || o.kind || o.cols || '1';
    let weights = Array.isArray(o.weights) && o.weights.length ? o.weights.map(Number) : LAYOUT_PRESETS[presetName];
    if (!weights && typeof presetName === 'string' && /^\d+(?:-\d+)*$/.test(presetName)) {
      weights = presetName.split('-').map(Number);
    }
    if (!weights || !weights.length) weights = [1];

    const totalGap = gap * Math.max(0, weights.length - 1);
    const usableW = Math.max(60, area.w - totalGap);
    const sumW = weights.reduce((acc, v) => acc + (v > 0 ? v : 1), 0);

    const slots = [];
    let curX = area.x;
    for (let i = 0; i < weights.length; i++) {
      const wt = weights[i] > 0 ? weights[i] : 1;
      let sw = usableW * (wt / sumW);
      let sh = area.h;
      let sx = curX;
      let sy = area.y;
      if (o.maxW != null && sw > o.maxW) {
        sx += (sw - o.maxW) * 0.5;
        sw = o.maxW;
      }
      if (o.maxH != null && sh > o.maxH) {
        sy += (sh - o.maxH) * 0.5;
        sh = o.maxH;
      }
      slots.push({
        x: sx,
        y: sy,
        w: sw,
        h: sh,
        cx: sx + sw * 0.5,
        cy: sy + sh * 0.5,
      });
      curX += usableW * (wt / sumW) + gap;
    }

    // Return an Array of slot boxes enriched with named accessors so both destructuring and property lookup work.
    slots.slots = slots.slice();
    slots.area = area;
    slots.gap = gap;
    slots.left = slots[0];
    slots.right = slots[slots.length - 1];
    slots.center = slots.length === 3 ? slots[1] : slots[0];
    slots.hero = slots[0];
    slots.read = slots[1] || slots[0];
    return slots;
  }

  // ==========================================================================================
  // V5 redesign (W1-B, user-picked option A in every group). Each public helper draws the V4 riso
  // look when isRiso(S); otherwise it falls back to the V3 *Legacy implementation above, unchanged.
  // ==========================================================================================

  // ---------- knockout (A · paper pill) ----------
  // Paper-stock window with a feathered paper halo and a quiet 4B rim. Always a riso cell, never a flat
  // paper card. opts: { pad: 22, r, a, rim: true, rimC: 'mute', halo: true, fillAlpha: 0.97 } -> padded box.
  function knockoutV4(S, box, o) {
    const pad = o.pad != null ? o.pad : 22;
    const a = o.a != null ? o.a : 1;
    const k = { x: (box.x || 0) - pad, y: (box.y || 0) - pad, w: (box.w || 0) + pad * 2, h: (box.h || 0) + pad * 2 };
    if (!(k.w > 1 && k.h > 1) || !(a > 0.002)) return k;
    const r = o.r != null ? o.r : Math.min(26, k.w * 0.5, k.h * 0.5);
    if (o.halo !== false) {
      S.cell(rrPts(k.x - 8, k.y - 8, k.w + 16, k.h + 16, r + 4), { hollow: true, fillAlpha: 0.5, lc: 'paper', w: 2.4, a, live: 0 });
    }
    S.cell(rrPts(k.x, k.y, k.w, k.h, r), {
      hollow: true, fillAlpha: o.fillAlpha != null ? o.fillAlpha : 0.97, lc: o.rim === false ? 'paper' : (o.rimC || 'mute'), w: 1.2, a, live: 0,
    });
    return k;
  }

  function knockout(S, box, opts) {
    const o = opts || {};
    if (!box) return null;
    return isRiso(S) ? knockoutV4(S, box, o) : knockoutLegacy(S, box, o);
  }

  // ---------- dimLine (A · drafting) ----------
  // Dashed witness lines, crayon pip end points, and the label set inline in a gap of the line (never on it).
  // opts: { label, math, size: 34, font: 'num', c: 'ink', labelC, w: 'fine', witness: 26 | false,
  //         witnessSide: 1 | -1, inline (default true unless side/gap given), side, gap, ticks, dash, mute, a }
  function dimLineV4(S, x1, y1, x2, y2, o) {
    const sc = Number(o.scale) || 1;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) return { x: x1, y: y1, w: 0, h: 0 };
    const ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
    const c = o.c || 'ink';
    const a = o.a != null ? o.a : 1;
    const sw = w(S, o.w || 'fine', sc);
    const endR = (o.endR != null ? o.endR : 5.5) / sc;
    const size = Math.max(34, Number(o.size) || 34);
    const font = o.font || 'num';
    const muted = isMuted(S, o);
    const hasLabel = o.label != null && !muted;
    let inline = o.inline != null ? Boolean(o.inline) : (o.side == null && o.gap == null);
    const isMath = Boolean(o.math || (hasLabel && String(o.label).indexOf('\\') !== -1));
    const mx = (x1 + x2) * 0.5, my = (y1 + y2) * 0.5;

    let gapHalf = 0;
    if (hasLabel && inline) {
      const m = estimateTextBox(0, 0, o.label, size, 'middle', isMath, S, font);
      gapHalf = Math.min(
        Math.abs(ux) > 1e-6 ? (m.w * 0.5) / Math.abs(ux) : Infinity,
        Math.abs(uy) > 1e-6 ? (m.h * 0.5) / Math.abs(uy) : Infinity
      ) + 12;
      if (!(gapHalf * 2 < len - endR * 4 - 16)) { inline = false; gapHalf = 0; }
    }
    const side = o.side === 'right' || o.side === 'below' ? 1 : -1;
    const wSide = o.witnessSide != null ? (o.witnessSide < 0 ? -1 : 1) : (inline ? 1 : -side);

    withReg(S, () => {
      if (o.witness !== false) {
        const wl = (o.witness != null && o.witness !== true ? Number(o.witness) : 26) / sc;
        const back = 12 / sc;
        for (const [px, py] of [[x1, y1], [x2, y2]]) {
          S.line(px - nx * back * wSide, py - ny * back * wSide, px + nx * wl * wSide, py + ny * wl * wSide, {
            c: 'mute', w: w(S, 'hair', sc), a: a * 0.9, dash: [5, 5], wobble: 0, reg: true,
          });
        }
      }
      const segs = gapHalf > 0
        ? [[x1, y1, mx - ux * gapHalf, my - uy * gapHalf], [mx + ux * gapHalf, my + uy * gapHalf, x2, y2]]
        : [[x1, y1, x2, y2]];
      for (const sg of segs) {
        S.line(sg[0], sg[1], sg[2], sg[3], { c, w: sw, a, dash: o.dash, wobble: 0, reg: true, noCut: gapHalf > 0 || undefined });
        reserveLine(S, sg[0], sg[1], sg[2], sg[3]);
      }
      if (o.ticks) {
        const tw = (o.tickR != null ? o.tickR : 5) / sc;
        S.line(x1 - (ux + nx) * tw, y1 - (uy + ny) * tw, x1 + (ux + nx) * tw, y1 + (uy + ny) * tw, { c, w: sw, a, wobble: 0, reg: true });
        S.line(x2 - (ux + nx) * tw, y2 - (uy + ny) * tw, x2 + (ux + nx) * tw, y2 + (uy + ny) * tw, { c, w: sw, a, wobble: 0, reg: true });
      }
    });
    S.pip(x1, y1, endR, { c, a });
    S.pip(x2, y2, endR, { c, a });
    if (hasLabel) {
      withReg(S, () => {
        const gap = (o.gap != null ? o.gap : 30) / sc;
        const lx = inline ? mx : mx + nx * gap * side;
        const ly = inline ? my : my + ny * gap * side;
        drawTextSlot(S, lx, ly, o.label, {
          size, c: o.labelC || c, font, math: o.math, anchor: 'middle', mute: o.mute, a,
          fixed: inline || undefined, avoidObstacles: !inline,
        });
      });
    }
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2), maxY = Math.max(y1, y2);
    return { x: minX - endR, y: minY - endR, w: maxX - minX + endR * 2, h: maxY - minY + endR * 2 };
  }

  function dimLine(S, x1, y1, x2, y2, opts) {
    const o = opts || {};
    return isRiso(S) ? dimLineV4(S, x1, y1, x2, y2, o) : dimLineLegacy(S, x1, y1, x2, y2, o);
  }

  // ---------- scaleBar (A · drafting checker bar) ----------
  // Alternating c / paper segments inside a crisp outline, label above (labelDy < 0) or below, optional
  // paper-pill backdrop. Call as scaleBar(S, x, y, lenPx, '10 µm', opts) or scaleBar(S, x, y, lenPx,
  // { value: 10, unit: 'µm', ... }). opts: { value, unit: 'µm', segments: 4, c: 'ink', altC: 'paper',
  // barH: 10, backdrop: false, labelDy: -30, size: 34, labelC, mute, a }. y is the bar's centre line.
  function scaleBarV4(S, x, y, lenPx, labelText, o) {
    const sc = Number(o.scale) || 1;
    const c = o.c || 'ink';
    const alt = o.altC || 'paper';
    const a = o.a != null ? o.a : 1;
    const bh = (o.barH != null ? o.barH : 10) / sc;
    const segs = Math.max(1, Math.round(o.segments != null ? o.segments : 4));
    const size = Math.max(34, Number(o.size) || 34);
    const text = labelText != null ? String(labelText)
      : (o.value != null ? `${o.value} ${o.unit != null ? o.unit : 'µm'}` : null);
    const showText = text != null && !isMuted(S, o);
    const minClear = bh * 0.5 + size * 0.47 + 6;
    let dyL = o.labelDy != null ? o.labelDy : -30;
    dyL = dyL < 0 ? Math.min(dyL, -minClear) : Math.max(dyL, minClear);

    if (o.backdrop && showText) {
      const m = estimateTextBox(x + lenPx * 0.5, y + dyL, text, size, 'middle', false, S, 'label');
      const bx = Math.min(x, m.x);
      const by = Math.min(y - bh * 0.5, m.y);
      const bx2 = Math.max(x + lenPx, m.x + m.w);
      const by2 = Math.max(y + bh * 0.5, m.y + m.h);
      knockoutV4(S, { x: bx, y: by, w: bx2 - bx, h: by2 - by }, { pad: 14, halo: false, a: a * 0.98 });
    }
    withReg(S, () => {
      const sw = lenPx / segs;
      for (let i = 0; i < segs; i++) {
        const col = i % 2 === 0 ? c : alt;
        S.poly([[x + i * sw, y - bh * 0.5], [x + (i + 1) * sw, y - bh * 0.5], [x + (i + 1) * sw, y + bh * 0.5], [x + i * sw, y + bh * 0.5]], {
          sharp: true, c: col, fc: col, fill: 'solid', w: 0, a, wobble: 0, off: false, reg: true,
        });
      }
      S.poly([[x, y - bh * 0.5], [x + lenPx, y - bh * 0.5], [x + lenPx, y + bh * 0.5], [x, y + bh * 0.5]], {
        sharp: true, c, fill: null, w: w(S, o.w || 1.6, sc), a, wobble: 0, off: false, reg: true,
      });
      reserveLine(S, x, y, x + lenPx, y);
      if (showText) {
        drawTextSlot(S, x + lenPx * 0.5, y + dyL, text, {
          size, c: o.labelC || 'ink', font: o.font || 'label', anchor: 'middle', mute: o.mute, a, fixed: true,
        });
      }
    });
    return { x, y: y - bh * 0.5, w: lenPx, h: bh };
  }

  function scaleBar(S, x, y, lenPx, labelText, opts) {
    let lt = labelText;
    let o = opts || {};
    if (lt != null && typeof lt === 'object') { o = lt; lt = null; }
    if (!isRiso(S)) {
      const txt = lt != null ? lt : (o.value != null ? `${o.value} ${o.unit != null ? o.unit : 'µm'}` : null);
      return scaleBarLegacy(S, x, y, lenPx, txt, o);
    }
    return scaleBarV4(S, x, y, lenPx, lt, o);
  }

  // ---------- bluntArrow (A · ink shaft + thick ink T-bar) ----------
  // The shaft stops at the bar; the bar is a crisp crayon-filled capsule across the last segment.
  // opts: { c: 'ink', w: 'fine', bar: 14 (half length), barT (half thickness), dash, a, scale }.
  function bluntArrowV4(S, pts, o) {
    const sc = Number(o.scale) || 1;
    const c = o.c || 'ink';
    const a = o.a != null ? o.a : 1;
    if (!(a > 0.002)) return;
    // V5: coloured inhibition shafts read at slide distance: 3.6 px default, never under 3 px.
    const sw = Math.max(3 / sc, w(S, o.w || 3.6, sc));
    const barHalf = (o.bar != null ? o.bar : 16) / sc;
    const barT = (o.barT != null ? o.barT : Math.max(5, sw * 1.5, (o.bar != null ? o.bar : 16) * 0.3)) / sc;
    const pPrev = pts[pts.length - 2];
    const pEnd = pts[pts.length - 1];
    const dx = pEnd[0] - pPrev[0];
    const dy = pEnd[1] - pPrev[1];
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    const nx = -uy, ny = ux;
    const back = Math.min(barT, len * 0.5);
    const shaft = pts.slice(0, -1).concat([[pEnd[0] - ux * back, pEnd[1] - uy * back]]);
    withReg(S, () => {
      S.path(shaft, { c, w: sw, a, dash: o.dash, wobble: 0, reg: true });
      for (let i = 1; i < shaft.length; i++) reserveLine(S, shaft[i - 1][0], shaft[i - 1][1], shaft[i][0], shaft[i][1]);
    });
    S.cell(stadiumPts(pEnd[0], pEnd[1], nx, ny, barHalf, barT), { c, fillAlpha: 0.95, lc: c, w: 1, a, live: 0 });
  }

  function bluntArrow(S, pts, opts) {
    if (!pts || pts.length < 2) return;
    const o = opts || {};
    if (isRiso(S)) bluntArrowV4(S, pts, o);
    else bluntArrowLegacy(S, pts, o);
  }

  // ---------- marker (A · 4B pencil, non-circling) ----------
  // kinds: 'box' (4B pencil rounded outline, the default), 'underline' (pencil sliver that draws on),
  // 'focus' (lifted-card edge: plate-shadow strips right + bottom and a 4B rim; opts.under: true draws a
  // full V4 stock lift and must be called BEFORE the target), 'highlight' (crayon band under the lower half).
  // Legacy kinds map silently: circle -> box, bracket -> underline, corners -> focus; 'tick' keeps V3.
  // opts: { kind, c: 'c3', draw, a, pad, r, w, within, under }. Always live: 0.
  const MARKER_ALIAS = { circle: 'box', bracket: 'underline', corners: 'focus' };
  function markerV4(S, b, o) {
    const baseA = o.a != null ? clamp(o.a, 0, 1) : 1;
    const p = o.draw != null ? clamp(o.draw, 0, 1) : 1;
    if (baseA <= 0.002 || p <= 0.002) return null;
    const kind = MARKER_ALIAS[o.kind] || o.kind || 'box';
    const c = o.c || 'c3';
    const within = o.within || (S && S._microOcc && S._microOcc.within) || DEFAULT_WITHIN;
    const safeL = within.x + 6, safeT = within.y + 6;
    const safeR = within.x + within.w - 6, safeB = within.y + within.h - 6;
    const A = baseA * p;
    const run = () => {
      if (kind === 'box') {
        const pad = o.pad != null ? o.pad : 12;
        const x0 = clamp(b.x - pad, safeL, safeR), y0 = clamp(b.y - pad * 0.8, safeT, safeB);
        const x1 = clamp(b.x + b.w + pad, safeL, safeR), y1 = clamp(b.y + b.h + pad * 0.8, safeT, safeB);
        S.cell(rrPts(x0, y0, Math.max(8, x1 - x0), Math.max(8, y1 - y0), o.r != null ? o.r : 14), {
          hollow: true, fillAlpha: 0, lc: c, w: o.w || 2.6, a: A, live: 0,
        });
      } else if (kind === 'underline') {
        const uy = Math.min(safeB - 8, b.y + b.h + 8);
        const full = b.w + 12;
        S.cell(rrPts(b.x - 6, uy, Math.max(8, full * p), 8, 4), { c, fillAlpha: 0.9, lc: c, w: 1.1, a: baseA, live: 0 });
      } else if (kind === 'focus') {
        const pad = o.pad != null ? o.pad : 14;
        const x0 = clamp(b.x - pad, safeL, safeR), y0 = clamp(b.y - pad * 0.8, safeT, safeB);
        const x1 = clamp(b.x + b.w + pad, safeL, safeR), y1 = clamp(b.y + b.h + pad * 0.8, safeT, safeB);
        if (o.under && typeof S.plotBox === 'function') {
          S.plotBox(x0, y0, x1 - x0, y1 - y0, { a: A });
        } else {
          const t = 10, off = 12, sh = shadeTok(S);
          S.crayon(rrPts(x1, y0 + off, t, y1 - y0, 3), { c: sh, fa: 0.42, op: 0.32, mis: 0, a: A });
          S.crayon(rrPts(x0 + off, y1, x1 - x0 - off + t, t, 3), { c: sh, fa: 0.42, op: 0.32, mis: 0, a: A });
          S.cell(rrPts(x0, y0, x1 - x0, y1 - y0, 8), { hollow: true, fillAlpha: 0, lc: 'ink', w: 1.8, a: A * 0.85, live: 0 });
        }
      } else if (kind === 'highlight') {
        S.crayon(rrPts(b.x - 10, b.y + b.h * 0.42, b.w + 20, b.h * 0.66, 6), { c, fa: 0.24, op: 0.28, a: A });
      }
    };
    if (kind === 'tick') return markerLegacy(S, b, o);
    if (typeof S.g === 'function') S.g({ reg: false, live: 0 }, run);
    else run();
    return { kind, box: b };
  }

  function marker(S, targetBox, opts) {
    const o = opts || {};
    if (!isRiso(S)) return markerLegacy(S, targetBox, o);
    const b = normalizeTargetBox(targetBox);
    if (!b) return null;
    return markerV4(S, b, o);
  }

  // ---------- cell (A · paper stock + crayon tint) ----------
  // Rounded paper-stock cell with a quiet 4B rim, a soft -24 deg crayon polarity tint (posC / negC; never
  // tone, dots or hatch behind the digits), a corner polarity pip (filled +, hollow -), crisp ink digits
  // >= 34 px, and active: a c3 4B rim plus an outer 4B ring.
  // opts: { maxAbs, posC: 'c1', negC: 'c2', activeC: 'c3', active, signed, bar (pip; false hides), border,
  //         borderC, r, dec, fmt, text, sign (+ prefix), size, textC, font, showVal, mute, a, allowOverlap }
  function cellV4(S, box, val, o) {
    const dark = isDark(S);
    const a = o.a != null ? clamp(o.a, 0, 1) : 1;
    const v = Number(val);
    const isNum = Number.isFinite(v);
    const maxAbs = Math.max(1e-6, Number(o.maxAbs) || 1);
    const mag = isNum ? clamp(Math.abs(v) / maxAbs, 0, 1) : 0;
    const posC = o.posC || 'c1';
    const negC = o.negC || 'c2';
    const activeC = o.activeC || 'c3';
    const signed = o.signed !== false;
    const tinted = signed && isNum && Math.abs(v) > 1e-9;
    const hue = v > 0 ? posC : negC;
    const minSide = Math.min(box.w, box.h);
    const r = o.r != null ? o.r : Math.min(18, minSide * 0.2);
    const inset = clamp(minSide * 0.06, 2, 6);

    if (a > 0.002) {
      const rimC = o.border === false ? 'paper' : (o.borderC || (o.active ? activeC : 'mute'));
      S.cell(rrPts(box.x, box.y, box.w, box.h, r), { hollow: true, fillAlpha: 1, lc: rimC, w: o.active ? 2.4 : 1.4, a, live: 0 });
      if (tinted) {
        S.crayon(rrPts(box.x + inset, box.y + inset, box.w - inset * 2, box.h - inset * 2, Math.max(1, r - inset * 0.5)), {
          c: hue,
          fa: dark ? 0.06 + 0.12 * mag : 0.07 + 0.15 * mag,
          op: dark ? 0.08 + 0.13 * mag : 0.10 + 0.16 * mag,
          mis: Math.min(2, inset * 0.4),
          a,
        });
      }
      if (o.bar !== false && tinted && minSide >= 48) {
        const pr = clamp(minSide * 0.06, 4, 7);
        S.pip(box.x + inset + pr + 4, box.y + inset + pr + 4, pr, { c: hue, filled: v > 0, a });
      }
      if (o.active) {
        const g = clamp(minSide * 0.06, 4, 8);
        S.cell(rrPts(box.x - g, box.y - g, box.w + g * 2, box.h + g * 2, r + g * 0.75), { hollow: true, fillAlpha: 0, lc: activeC, w: 2.4, a, live: 0 });
      }
    }

    if (!isMuted(S, o) && o.showVal !== false && val != null) {
      let txt;
      if (o.text != null) txt = String(o.text);
      else if (typeof o.fmt === 'function') txt = String(o.fmt(v));
      else if (isNum) {
        txt = o.dec != null ? fmt(v, o.dec) : (Number.isInteger(v) ? (v < 0 ? '−' + Math.abs(v) : String(v)) : fmt(v, 1));
        if (o.sign && v > 0) txt = '+' + txt;
      } else {
        txt = String(val);
      }
      const sz = Math.max(34, Number(o.size) || Math.min(44, Math.round(minSide * 0.46)));
      withReg(S, () => {
        label(S, txt, [box.x + box.w * 0.5, box.y + box.h * 0.5], {
          size: sz,
          c: o.textC || 'ink',
          font: o.font || 'num',
          anchor: 'middle',
          preserveCase: true,
          a,
          mute: o.mute,
          fixed: true,
          avoidObstacles: false,
          allowOverlap: Boolean(o.allowOverlap),
        });
      });
    }
    return { box, val, cx: box.x + box.w * 0.5, cy: box.y + box.h * 0.5 };
  }

  function cell(S, box, val, opts) {
    if (!box) return null;
    const o = opts || {};
    return isRiso(S) ? cellV4(S, box, val, o) : cellLegacy(S, box, val, o);
  }

  Ink.micro = {
    STROKE_TABLE,
    isDark,
    isMuted,
    w,
    plane,
    withReg,
    rectSharp,
    fmt,
    beginFrame,
    resetOcc,
    reserveBox,
    reserveLine,
    checkOverlaps,
    label,
    bluntArrow,
    dataPoint,
    axisPro,
    dimLine,
    scaleBar,
    brace,
    pips,
    loupe,
    vector,
    quiver,
    fixedPoint,
    leader,
    knockout,
    marker,
    cell,
    layout,
    // V5 (W1-B) helpers
    isRiso,
    rrPts,
    stadiumPts,
    measuredWidth,
  };
})(typeof window !== 'undefined' ? window : globalThis);
