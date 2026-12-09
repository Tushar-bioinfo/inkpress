(function (global) {
  'use strict';

  // bayesPopulation (W4-C V5): one Bayes population read two ways.
  //   flow   (rare, p < 0.12): prior condition column -> condition-hue ribbons -> countable positive pip tray
  //                            (stacked TP / all-positive ratio + PPV pill) and a hatched test-negative card.
  //   mosaic (common):         unit-square crayon mosaic (TP / FP wash + countable discs, FN paper + hollow discs,
  //                            TN mute hatch) with the conditional posterior strip below the square.
  // Every word on the page comes from params (labels), never from this file. Palette tokens only, seeded bodies.
  const Ink = (global.Ink = global.Ink || {});
  if (!Ink.comp || !Ink.micro) return;

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const seg = (v, a, b) => clamp((v - a) / Math.max(1e-6, b - a), 0, 1);
  const num = (...vals) => {
    for (const v of vals) if (v != null && v !== '' && Number.isFinite(Number(v))) return Number(v);
    return NaN;
  };

  const LABELS = {
    conditionLabel: 'condition', positiveLabel: 'has it', negativeLabel: 'clear',
    testLabel: 'test +', testNegLabel: 'test −',
    tpLabel: 'TP', fpLabel: 'FP', fnLabel: 'FN', tnLabel: 'TN', unitLabel: 'people',
  };
  const DEFAULT_PARTS = ['population', 'tree', 'posterior', 'formula'];
  const RARE_BELOW = 0.12;

  // Integer-count Bayes: every displayed number (and PPV) comes from the same rounded counts.
  function computeBayes(p) {
    const prev = clamp(num(p.prior, p.p, 0.02), 0.002, 0.98);
    const sens = clamp(num(p.tpr, p.sens, 0.90), 0.01, 0.999);
    const fpr = num(p.fpr);
    const spec = clamp(Number.isFinite(fpr) ? 1 - fpr : num(p.spec, 0.85), 0.01, 0.999);
    const N = Math.max(100, Math.round(num(p.totalCount, p.popCount, 1000)));
    const nSick = Math.max(1, Math.round(prev * N));
    const nWell = N - nSick;
    const nTP = Math.round(nSick * sens);
    const nFN = nSick - nTP;
    const nFP = Math.round(nWell * (1 - spec));
    const nTN = nWell - nFP;
    const nPos = nTP + nFP;
    const ppv = nPos > 0 ? nTP / nPos : 0;
    return {
      p: prev, sens, spec, tp: nTP / N, fn: nFN / N, fp: nFP / N, tn: nTN / N, pos: nPos / N, ppv, ppvPct: ppv * 100,
      N, nSick, nWell, nTP, nFN, nFP, nTN, nPos,
    };
  }

  const modeOf = (p, m) => (p.layout === 'flow' || p.layout === 'mosaic' ? p.layout : m.p < RARE_BELOW ? 'flow' : 'mosaic');
  function labelsOf(p) {
    const o = {};
    for (const k of Object.keys(LABELS)) o[k] = p[k] != null && p[k] !== '' ? String(p[k]) : LABELS[k];
    return o;
  }
  function partsOf(p) {
    const list = Array.isArray(p.parts) && p.parts.length ? p.parts.map(String) : DEFAULT_PARTS;
    const h = (k) => list.indexOf(k) !== -1;
    const has = {
      population: h('population') || h('sq') || h('square'),
      tree: h('tree'),
      posterior: h('posterior'),
      formula: h('formula'),
      loupe: h('loupe') || p.showLoupe === true,
    };
    if (!has.population && !has.posterior && !has.formula) { has.population = true; has.posterior = true; }
    return has;
  }

  // ---------- geometry helpers ----------
  const tw = (str, size) => String(str).length * size * 0.62;      // label-font width estimate
  const tagW = (str, size) => tw(str, size) + 54;                  // S.tag pill (padX 24 + rim)
  const tagH = (size) => size + 22;
  const fracW = (n, size) => String(n).length * size * 0.56 + 18;  // stacked \dfrac: width of the longer number
  const pctStr = (m) => `${m.ppvPct.toFixed(1)}%`;
  const rectPts = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const inset = (b, d) => ({ x: b.x + d, y: b.y + d, w: Math.max(8, b.w - 2 * d), h: Math.max(8, b.h - 2 * d) });

  // Lay `count` disc centres row-major on a square pitch, centred in region.
  function gridIn(region, count, maxR) {
    if (!(count > 0) || !(region.w > 2 && region.h > 2)) return { pts: [], r: 0, pitch: 0, cols: 1, rows: 0, ox: region.x, oy: region.y };
    const cols = Math.max(1, Math.min(count, Math.round(Math.sqrt((count * region.w) / region.h)) || 1));
    const rows = Math.ceil(count / cols);
    const pitch = Math.min(region.w / cols, region.h / rows);
    const ox = region.x + (region.w - cols * pitch) / 2;
    const oy = region.y + (region.h - rows * pitch) / 2;
    const pts = [];
    for (let i = 0; i < count; i++) pts.push([ox + ((i % cols) + 0.5) * pitch, oy + (Math.floor(i / cols) + 0.5) * pitch]);
    return { pts, r: Math.min(maxR, pitch * 0.36), pitch, cols, rows, ox, oy };
  }
  // Smoothstep band between two vertical spans (x0 -> x1); closed outline.
  function ribbon(y0a, y0b, y1a, y1b, x0, x1) {
    const n = 28, top = [], bot = [];
    const s = (t) => t * t * (3 - 2 * t);
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t;
      top.push([x, y0a + (y1a - y0a) * s(t)]);
      bot.push([x, y0b + (y1b - y0b) * s(t)]);
    }
    return { pts: top.concat(bot.slice().reverse()), top, bot };
  }
  function addDiscPath(buf, cx, cy, r) {
    const rr = r.toFixed(1), d2 = (2 * r).toFixed(1);
    buf.push(`M${(cx - r).toFixed(1)},${cy.toFixed(1)}a${rr},${rr},0,1,0,${d2},0a${rr},${rr},0,1,0,-${d2},0Z`);
  }

  // ---------- mock-safe V4 drawing kit (every stage-only call is guarded) ----------
  // V5 dim: the comp's own lit accents (crop pill / strip) must not fade the answer side; only the negatives recede
  const keep = (S, fn) => (typeof S.g === 'function' ? S.g({ dim: false }, fn) : fn());

  function kit(S, mute) {
    const M = Ink.micro;
    const riso = typeof M.isRiso === 'function' && M.isRiso(S);
    const reg = { wobble: 0, off: false, reg: true };
    const K = {
      riso,
      ground(b, seed) {
        if (!b || !(b.w > 8 && b.h > 8)) return;
        if (typeof S.plotBox === 'function') S.plotBox(b.x, b.y, b.w, b.h, { seed });
        else S.poly(rectPts(b.x, b.y, b.w, b.h), Object.assign({ c: 'mute', fill: null, w: M.w(S, 'hair'), a: 0.55, sharp: true }, reg));
      },
      // dimmed crayon wash (background) or a stronger crayon block; flat tint without riso
      wash(pts, c, seed, strong, a) {
        if (!pts || pts.length < 3) return;
        if (typeof S.crayon === 'function') {
          S.crayon(pts, strong ? { c, seed, fa: 0.55, op: 0.5, mis: 1.5, a } : { c, wash: true, seed, a });
        } else {
          S.poly(pts, Object.assign({ c, fc: c, fill: 'solid', fillAlpha: strong ? 0.5 : 0.16, w: 0, a }, reg));
        }
      },
      // test-negative / absent ground: hatch in the given hue (stroke token stays 'mute', like S.bar hatch segments)
      hatch(pts, fc, a) {
        if (!pts || pts.length < 3) return;
        S.poly(pts, Object.assign({ c: 'mute', fc, fill: 'hatch', w: 0, a }, reg));
      },
      frame(x, y, w, h, c, wTok, a) {
        if (!(w > 1 && h > 1)) return;
        S.rect(x, y, w, h, { pen: '4b', w: wTok || 'guide', c, a, fill: null });
      },
      // countable discs: riso pips on a real stage (<= cap), else ONE batched compound path (one "M" per disc)
      discs(pts, r, tok, filled, a, seed0, usePip) {
        if (!pts.length || !(r > 0.6)) return;
        if (usePip && riso) {
          for (let i = 0; i < pts.length; i++) S.pip(pts[i][0], pts[i][1], r, { c: tok, filled, seed: seed0 + i, a });
          return;
        }
        const buf = [];
        for (const q of pts) addDiscPath(buf, q[0], q[1], r);
        S.path(buf.join(''), filled
          ? { c: 'ink', fc: tok, fill: 'solid', fillAlpha: 0.94, w: M.w(S, 'hair'), a }
          : { c: tok, fc: 'paper', fill: 'solid', fillAlpha: 0.92, w: M.w(S, 'hair'), a });
      },
      // split posterior strip: [TP | FP] (S.bar wax body on a real stage)
      bar(b, ppv, cP, cN, live) {
        if (typeof S.bar === 'function' && Ink.riso) {
          S.bar(b.x, b.y, b.w, b.h, [{ frac: ppv, c: cP, live: live > 0.01 ? live : undefined }, { frac: 1 - ppv, c: cN }], { ticks: false, id: 'bp-post' });
          return;
        }
        const tpW = b.w * ppv;
        if (tpW > 0.5) S.poly(rectPts(b.x, b.y, tpW, b.h), Object.assign({ c: cP, fc: cP, fill: 'solid', fillAlpha: 0.62, w: 0 }, reg));
        if (b.w - tpW > 0.5) S.poly(rectPts(b.x + tpW, b.y, b.w - tpW, b.h), Object.assign({ c: cN, fc: cN, fill: 'solid', fillAlpha: 0.62, w: 0 }, reg));
        S.poly(rectPts(b.x, b.y, b.w, b.h), Object.assign({ c: 'ink', fill: null, w: M.w(S, 'guide'), sharp: true }, reg));
      },
      tag(x, y, str, o) {
        if (mute || str == null || str === '') return null;
        const bx = S.tag(x, y, String(str), Object.assign({ preserveCase: true }, o));
        if (bx && M.reserveBox) M.reserveBox(S, bx);
        return bx;
      },
      math(x, y, tex, size) {
        if (mute) return;
        S.math(x, y, tex, { size, c: 'ink' });
        if (M.reserveBox) M.reserveBox(S, { x: x - size * 0.9, y: y - size * 1.15, w: size * 1.8, h: size * 2.3 });
      },
      label(x, y, str, o) {
        if (mute || str == null || str === '') return null;
        return M.label(S, String(str), [x, y], Object.assign({ size: 34, font: 'label', preserveCase: true, anchor: 'middle' }, o));
      },
    };
    return K;
  }

  // ======================================================================================
  // FLOW geometry (rare): prior card | ribbons | positive card over a test-negative card
  // ======================================================================================
  function flowGeom(box, m, T, lod, has) {
    const L = lod === 'l';
    const B = inset(box, L ? 12 : 8);
    const wide = B.w >= 1300;
    const fs = L && wide ? 38 : 34;
    const g = L ? 20 : 12;
    const cp = L ? 20 : 10;
    const TH = tagH(fs);
    const hdrH = L ? fs + 22 : 0;
    const showPop = has.population;
    const showPost = has.posterior || has.formula;
    const showTree = has.tree && showPop && showPost;
    const pillFs = L ? (wide ? 52 : 44) : 34;
    const fracFs = L ? (wide ? 60 : 50) : 40;

    const colW = L ? clamp(B.w * 0.05, 44, 92) : clamp(B.w * 0.07, 24, 44);
    const chipW = L ? Math.max(tagW(`${m.nSick} ${T.positiveLabel}`, fs), tagW(`${m.nWell} ${T.negativeLabel}`, fs)) : 0;
    let priorW = L ? Math.max(cp * 2 + chipW + 14 + colW, tw(`${m.N} ${T.unitLabel}`, fs) + cp * 2) : colW + cp * 2;

    const fW = has.formula ? fracW(Math.max(m.nTP, m.nPos), fracFs) : 0;
    const pW = has.posterior ? tagW(pctStr(m), pillFs) : 0;
    const chipsW = L && has.posterior ? Math.max(tagW(`${T.tpLabel} ${m.nTP}`, fs), tagW(`${T.fpLabel} ${m.nFP}`, fs)) : 0;
    const rightColW = Math.max(chipsW, pW, fW);
    const besideMin = cp * 2 + (L ? 200 : 120) + 22 + rightColW;
    const ribMin = showTree ? Math.max(L ? 110 : 50, B.w * 0.14) : 0;

    let postW = 0;
    if (showPost && !showPop) { postW = B.w; priorW = 0; }
    else if (showPost) {
      const avail = B.w - priorW - g - (showTree ? ribMin + g : 0);
      postW = Math.max(L ? 220 : 130, Math.min(avail, Math.max(B.w * 0.4, besideMin)));
    } else priorW = Math.min(B.w, Math.max(priorW, B.w * 0.32));
    const beside = postW >= besideMin;
    const prior = showPop ? { x: showPost ? B.x : B.x + (B.w - priorW) / 2, y: B.y, w: priorW, h: B.h } : null;
    const postX = B.x + B.w - postW;

    // test-negative card (strip of hatched landing blocks; header + chips at L)
    let negH = 0, negRow2 = false, stripW = 0;
    if (showPost) {
      const inner = postW - 2 * cp;
      if (L) {
        stripW = clamp(inner * 0.25, 70, 220);
        const hdrW = tw(`${m.nFN + m.nTN} ${T.testNegLabel}`, fs);
        const nChipsW = tagW(`${T.fnLabel} ${m.nFN}`, fs) + 12 + tagW(`${T.tnLabel} ${m.nTN}`, fs);
        negRow2 = stripW + 16 + hdrW + 20 + nChipsW > inner;
        negH = cp * 2 + TH + (negRow2 ? 12 + TH : 0);
      } else {
        stripW = inner;
        negH = clamp(B.h * 0.14, 30, 60);
      }
    }
    const post = showPost ? { x: postX, y: B.y, w: postW, h: B.h - negH - g } : null;
    const neg = showPost ? { x: postX, y: B.y + B.h - negH, w: postW, h: negH } : null;
    const strip = neg ? { x: neg.x + cp, y: neg.y + cp, w: stripW, h: L ? TH : Math.max(8, negH - 2 * cp) } : null;

    // prior column blocks, top -> bottom: TP | FN | gap | FP | TN (condition-positive block on top)
    let col = null, yTP = 0, yFN = 0, yFP = 0, yTN = 0, hTP = 0, hFN = 0, hFP = 0, hTN = 0;
    if (prior) {
      col = { x: prior.x + prior.w - cp - colW, y: prior.y + cp + hdrH, w: colW, h: prior.h - 2 * cp - hdrH };
      const gap = L ? 12 : 8;
      const unit = (col.h - gap) / m.N;
      const hmin = (n, mn) => (n > 0 ? Math.max(mn, n * unit) : 0);
      hTP = hmin(m.nTP, L ? 10 : 5); hFN = hmin(m.nFN, 4); hFP = hmin(m.nFP, L ? 10 : 5);
      hTN = Math.max(0, col.h - gap - hTP - hFN - hFP);
      yTP = col.y; yFN = yTP + hTP; yFP = yFN + hFN + gap; yTN = yFP + hFP;
    }

    // positive card: tray + strip + (chips, ratio, pill) beside or below
    let tray = null, bar = null, chipTP = null, chipFP = null, fracC = null, pillC = null;
    if (post) {
      const ix = post.x + cp, iy = post.y + cp, iw = post.w - 2 * cp, ih = post.h - 2 * cp;
      const barH = has.posterior ? (L ? (wide ? 52 : 42) : 22) : 0;
      const pH = tagH(pillFs), fH = has.formula ? fracFs * 2.3 : 0;
      if (beside) {
        const trayW = iw - 22 - rightColW;
        tray = { x: ix, y: iy + hdrH + 6, w: trayW, h: ih - hdrH - 6 - (barH ? 16 + barH : 0) };
        bar = { x: ix, y: tray.y + tray.h + 16, w: trayW, h: barH };
        const rx = ix + trayW + 22 + rightColW / 2;
        if (L && has.posterior) { chipTP = [rx, iy + TH / 2]; chipFP = [rx, iy + TH * 1.5 + 12]; }
        pillC = [rx, barH ? bar.y + barH / 2 : iy + ih - pH / 2];
        const top = chipFP ? chipFP[1] + TH / 2 : iy;
        fracC = [rx, (top + (has.posterior ? pillC[1] - pH / 2 : iy + ih)) / 2];
      } else {
        const wTPc = tagW(`${T.tpLabel} ${m.nTP}`, fs), wFPc = tagW(`${T.fpLabel} ${m.nFP}`, fs);
        const chips2 = wTPc + wFPc + 20 > iw;   // too narrow for one chip row: stack them
        const rowsH = (L && has.posterior ? (chips2 ? 2 * TH + 24 : TH + 12) : 0) + Math.max(fH, has.posterior ? pH : 0);
        tray = { x: ix, y: iy + hdrH + 6, w: iw, h: Math.max(0, ih - hdrH - 6 - (barH ? 14 + barH : 0) - 14 - rowsH) };
        bar = { x: ix, y: tray.y + tray.h + 14, w: iw, h: barH };
        let y = bar.y + barH + 14;
        if (L && has.posterior) {
          if (chips2) {
            chipTP = [ix + iw / 2, y + TH / 2]; chipFP = [ix + iw / 2, y + TH * 1.5 + 12];
            y += 2 * TH + 24;
          } else {
            chipTP = [ix + wTPc / 2, y + TH / 2]; chipFP = [ix + iw - wFPc / 2, y + TH / 2];
            y += TH + 12;
          }
        }
        const rowH = Math.max(fH, has.posterior ? pH : 0);
        if (has.formula && has.posterior) { fracC = [ix + fW / 2 + 4, y + rowH / 2]; pillC = [ix + iw - pW / 2, y + rowH / 2]; }
        else { fracC = [ix + iw / 2, y + rowH / 2]; pillC = [ix + iw / 2, y + rowH / 2]; }
      }
      if (!has.posterior) { tray.h += barH; }
    }

    const grid = tray && has.posterior ? gridIn(tray, m.nPos, L ? 13 : 7) : null;
    const nNeg = m.nFN + m.nTN;
    let fnB = null, tnB = null, dFN = null, dTN = null;
    if (strip) {
      const fw = m.nFN > 0 ? Math.max(8, strip.w * m.nFN / Math.max(1, nNeg)) : 0;
      fnB = { x: strip.x, y: strip.y, w: fw, h: strip.h };
      tnB = { x: strip.x + fw + (fw ? 4 : 0), y: strip.y, w: strip.w - fw - (fw ? 4 : 0), h: strip.h };
      const fh = m.nFN > 0 ? Math.max(5, strip.h * m.nFN / Math.max(1, nNeg)) : 0;
      dFN = [strip.y, strip.y + fh];
      dTN = [strip.y + fh, strip.y + strip.h];
    }
    let dTP = null, dFP = null;
    if (grid && grid.rows) {
      const yE = grid.oy + grid.rows * grid.pitch;
      const yCut = grid.oy + (m.nTP / Math.max(1, m.nPos)) * grid.rows * grid.pitch;
      dTP = [grid.oy, Math.max(grid.oy + (m.nTP > 0 ? 10 : 0), yCut)];
      dFP = [dTP[1], Math.max(dTP[1] + 4, yE)];
    } else if (tray) {
      dTP = [tray.y, tray.y + tray.h * m.ppv];
      dFP = [dTP[1], tray.y + tray.h];
    }

    // named parts (stage coords). flow semantics: square / loupe = the countable positive tray, condBar under it.
    const tb = tray || (col ? { x: col.x, y: col.y, w: col.w, h: col.h } : inset(box, 12));
    const bb = bar && bar.h > 0 ? bar : { x: tb.x, y: tb.y + tb.h + 6, w: tb.w, h: 10 };
    const sickCol = col ? { x: col.x, y: yTP, w: col.w, h: Math.max(4, hTP + hFN) } : { x: tb.x + tb.w * 0.5, y: tb.y, w: tb.w * 0.5, h: tb.h };
    const wellCol = col ? { x: prior.x, y: yFP, w: col.x + col.w - prior.x, h: Math.max(4, hFP + hTN) } : { x: tb.x, y: tb.y, w: tb.w * 0.5, h: tb.h };
    const tpRows = grid && grid.rows ? Math.ceil(m.nTP / grid.cols) : 0;
    const fpRow0 = grid && grid.rows ? Math.floor(m.nTP / grid.cols) : 0;
    const parts = {
      square: tb,
      sickCol,
      wellCol,
      tp: grid && grid.rows ? { x: grid.ox, y: grid.oy, w: grid.cols * grid.pitch, h: Math.max(4, tpRows * grid.pitch) } : { x: tb.x, y: tb.y, w: tb.w, h: tb.h * m.ppv },
      fp: grid && grid.rows ? { x: grid.ox, y: grid.oy + fpRow0 * grid.pitch, w: grid.cols * grid.pitch, h: Math.max(4, (grid.rows - fpRow0) * grid.pitch) } : { x: tb.x, y: tb.y + tb.h * m.ppv, w: tb.w, h: tb.h * (1 - m.ppv) },
      fn: fnB && fnB.w > 0 ? fnB : (strip || { x: sickCol.x, y: sickCol.y + sickCol.h - 4, w: sickCol.w, h: 4 }),
      tn: tnB || { x: wellCol.x, y: wellCol.y, w: wellCol.w, h: wellCol.h },
      posContour: { x: tb.x - 8, y: tb.y - 8, w: tb.w + 16, h: bb.y + bb.h - tb.y + 16, pts: rectPts(tb.x - 8, tb.y - 8, tb.w + 16, bb.y + bb.h - tb.y + 16) },
      condBar: bb,
      ppvBar: { x: bb.x, y: bb.y, w: Math.max(8, bb.w * m.ppv), h: bb.h },
      dial: { x: sickCol.x - 4, y: sickCol.y - 4, w: sickCol.w + 8, h: Math.max(12, sickCol.h + 8) },
      loupe: tb,
    };
    return {
      L, B, fs, TH, cp, hdrH, pillFs, fracFs, beside, showPop, showPost, showTree, negRow2,
      prior, col, yTP, yFN, yFP, yTN, hTP, hFN, hFP, hTN, post, neg, strip, tray, bar, grid, chipTP, chipFP, fracC, pillC,
      fnB, tnB, dTP, dFP, dFN, dTN, parts,
    };
  }

  function drawFlow(S, box, p, m, T, ctx, has, crop) {
    const G = flowGeom(box, m, T, ctx.lod, has);
    const K = kit(S, ctx.mute);
    const M = Ink.micro;
    const cP = ctx.palette.subject, cN = ctx.palette.opposer, cA = ctx.palette.answer;
    const L = G.L;
    const negA = lerp(1, 0.6, crop);   // with the live pill (crop > 0.5) the engine dims these a further 0.45
    const lit = seg(crop, 0.05, 1);

    keep(S, () => {
      if (G.prior) K.ground(G.prior, 51);
      if (G.post) K.ground(G.post, 59);
    });
    if (G.neg) K.ground(G.neg, 60);

    // ---- ribbons (tree): negatives recede (condition-hue hatch), positives carry the answer (crayon wash) ----
    if (G.showTree && G.col) {
      const x0 = G.col.x + G.col.w;
      S.g({ a: negA }, () => {
        if (G.hTN > 0 && G.dTN && G.neg) {
          const r = ribbon(G.yTN, G.yTN + G.hTN, G.dTN[0], G.dTN[1], x0, G.neg.x);
          K.hatch(r.pts, cN, 0.3);
          S.path(r.top, { c: cN, w: M.w(S, 'guide'), a: 0.75, wobble: 0 });
          S.path(r.bot, { c: cN, w: M.w(S, 'guide'), a: 0.75, wobble: 0 });
        }
        if (G.hFN > 0 && G.dFN && G.neg && m.nFN > 0) {
          const r = ribbon(G.yFN, G.yFN + G.hFN, G.dFN[0], G.dFN[1], x0, G.neg.x);
          K.hatch(r.pts, cP, 0.5);
          // FN carries a handful of cases: one fine centreline, never a bold double edge
          S.path(r.top.map((q, i) => [q[0], (q[1] + r.bot[i][1]) / 2]), { c: cP, w: M.w(S, 'fine'), a: 0.6, wobble: 0 });
        }
      });
      keep(S, () => {
        if (G.dFP && G.hFP > 0) K.wash(ribbon(G.yFP, G.yFP + G.hFP, G.dFP[0], G.dFP[1], x0, G.post.x).pts, cN, 56);
        if (G.dTP && G.hTP > 0) K.wash(ribbon(G.yTP, G.yTP + G.hTP, G.dTP[0], G.dTP[1], x0, G.post.x).pts, cP, 55);
      });
    }

    // ---- prior column: condition blocks (test-positive crayon, test-negative hatch in the condition hue) ----
    if (G.col) {
      const c = G.col;
      keep(S, () => {
        if (G.hTP > 0) K.wash(rectPts(c.x, G.yTP, c.w, G.hTP), cP, 57, true);
        if (G.hFP > 0) K.wash(rectPts(c.x, G.yFP, c.w, G.hFP), cN, 58, true);
      });
      S.g({ a: negA }, () => {
        if (G.hFN > 0) K.hatch(rectPts(c.x, G.yFN, c.w, G.hFN), cP, 0.7);
        if (G.hTN > 0) K.hatch(rectPts(c.x, G.yTN, c.w, G.hTN), cN, 0.4);
      });
      keep(S, () => {
        K.frame(c.x, G.yTP, c.w, G.hTP + G.hFN, cP, L ? 'guide' : 'fine');
        K.frame(c.x, G.yFP, c.w, G.hFP + G.hTN, cN, L ? 'guide' : 'fine');
        if (L) {
          // header / strip names sit in rows flowGeom reserved for them: pinned (fixed), never nudged into tags or pips
          K.label(G.prior.x + G.prior.w / 2, G.prior.y + G.cp + G.hdrH / 2 - 4, `${m.N} ${T.unitLabel}`, { size: G.fs, fixed: true });
          const cx = G.prior.x + G.cp + (G.col.x - 14 - G.prior.x - G.cp) / 2;
          const sickY = Math.max(G.col.y + G.TH / 2, G.yTP + (G.hTP + G.hFN) / 2);
          const wellY = Math.max(sickY + G.TH + 10, G.yFP + (G.hFP + G.hTN) / 2);
          K.tag(cx, sickY, `${m.nSick} ${T.positiveLabel}`, { c: cP, size: G.fs });
          K.tag(cx, wellY, `${m.nWell} ${T.negativeLabel}`, { c: cN, size: G.fs });
        }
      });
    }

    // ---- positive card: countable pip tray (TP first, then FP), split strip, ratio, PPV pill ----
    if (G.post) keep(S, () => {
      if (has.posterior && G.grid) {
        if (L) K.label(G.tray.x + G.tray.w / 2, G.post.y + G.cp + G.hdrH / 2 - 4, `${m.nPos} ${T.testLabel}`, { size: G.fs, fixed: true });
        const usePip = L && m.nPos <= 420;
        K.discs(G.grid.pts.slice(0, m.nTP), G.grid.r, cP, true, 1, 1300, usePip);
        K.discs(G.grid.pts.slice(m.nTP), G.grid.r, cN, true, 1, 1300 + m.nTP, usePip);
        if (G.bar.h > 0) K.bar(G.bar, m.ppv, cP, cN, lit);
        if (G.chipTP) K.tag(G.chipTP[0], G.chipTP[1], `${T.tpLabel} ${m.nTP}`, { c: cP, size: G.fs });
        if (G.chipFP) K.tag(G.chipFP[0], G.chipFP[1], `${T.fpLabel} ${m.nFP}`, { c: cN, size: G.fs });
        K.tag(G.pillC[0], G.pillC[1], pctStr(m), { c: crop > 0.5 ? cA : cP, size: G.pillFs, live: lit > 0.01 ? lit : undefined });
        // crop bracket: the positive set (tray + strip) is the new denominator
        if (lit > 0.01) {
          const pc = G.parts.posContour;
          K.frame(pc.x, pc.y, pc.w, pc.h, cA, 'mark', lit);
        }
      }
      if (has.formula && G.fracC) K.math(G.fracC[0], G.fracC[1], `\\dfrac{${m.nTP}}{${m.nPos}}`, G.fracFs);
    });

    // ---- test-negative card: hatched landing blocks (FN in the condition hue, TN in the clear hue) + chips ----
    if (G.neg && G.strip) {
      S.g({ a: negA }, () => {
        if (G.fnB && G.fnB.w > 0) K.hatch(rectPts(G.fnB.x, G.fnB.y, G.fnB.w, G.fnB.h), cP, 0.75);
        if (G.tnB && G.tnB.w > 0) K.hatch(rectPts(G.tnB.x, G.tnB.y, G.tnB.w, G.tnB.h), cN, 0.45);
        K.frame(G.strip.x, G.strip.y, G.strip.w, G.strip.h, 'mute', 'fine');
        if (L) {
          const n = G.neg, s = G.strip;
          K.label(s.x + s.w + 16, s.y + s.h / 2, `${m.nFN + m.nTN} ${T.testNegLabel}`, { size: G.fs, anchor: 'start', fixed: true });
          const wFN = tagW(`${T.fnLabel} ${m.nFN}`, G.fs), wTN = tagW(`${T.tnLabel} ${m.nTN}`, G.fs);
          const cy = G.negRow2 ? s.y + s.h + 12 + G.TH / 2 : s.y + s.h / 2;
          const xR = n.x + n.w - G.cp;
          const xFN = G.negRow2 ? n.x + G.cp + wFN / 2 : xR - wTN - 12 - wFN / 2;
          const xTN = G.negRow2 ? n.x + G.cp + wFN + 12 + wTN / 2 : xR - wTN / 2;
          K.tag(xFN, cy, `${T.fnLabel} ${m.nFN}`, { c: cP, size: G.fs });
          K.tag(xTN, cy, `${T.tnLabel} ${m.nTN}`, { c: cN, size: G.fs });
        }
      });
    }
    return G.parts;
  }

  // ======================================================================================
  // MOSAIC geometry (common): unit square (+ strip below) | readout card (+ optional loupe card)
  // ======================================================================================
  function mosaicGeom(box, m, T, lod, has) {
    const L = lod === 'l';
    const B = inset(box, L ? 12 : 8);
    const wide = B.w >= 1300;
    const fs = L && wide ? 38 : 34;
    const g = L ? 20 : 12;
    const cp = L ? 20 : 10;
    const TH = tagH(fs);
    const pillFs = L ? (wide ? 52 : 44) : 34;
    const fracFs = L ? (wide ? 60 : 50) : 40;
    const showPost = has.posterior || has.formula;
    const barH = has.posterior ? (L ? (wide ? 52 : 42) : 22) : 0;
    const dialH = L ? TH + 12 : 0;
    const labH = L ? fs + 20 : 0;
    const condH = barH ? barH + (L ? 22 : 12) : 0;
    const hdrH = L ? fs + 22 : 0;

    const fW = has.formula ? fracW(Math.max(m.nTP, m.nPos), fracFs) : 0;
    const pW = has.posterior ? tagW(pctStr(m), pillFs) : 0;
    const chipsW = L && has.posterior ? Math.max(tagW(`${T.tpLabel} ${m.nTP}`, fs), tagW(`${T.fpLabel} ${m.nFP}`, fs)) : 0;
    const colW = Math.max(chipsW, pW, fW, L ? tw(`${m.nPos} ${T.testLabel}`, fs) : 0);
    const rightMin = showPost ? colW + 2 * cp : 0;

    const sqH = B.h - 2 * cp - dialH - labH - condH;
    const sqW = B.w - (showPost ? rightMin + g : 0) - 2 * cp - (L ? 24 : 0);
    const sq = Math.max(40, Math.min(sqH, sqW));
    let leftW = showPost ? Math.min(B.w - rightMin - g, sq + 2 * cp + (L ? 120 : 24)) : B.w;
    let rightW = showPost ? B.w - leftW - g : 0;
    if (!showPost) leftW = B.w;
    // a very wide readout card reads empty: cap it and give the spare width to the square's card
    if (showPost) {
      const cap = Math.max(rightMin, B.w * (L ? 0.38 : 0.46));
      if (rightW > cap) { rightW = cap; leftW = B.w - rightW - g; }
    }
    const left = { x: B.x, y: B.y, w: leftW, h: B.h };
    const right = showPost ? { x: B.x + leftW + g, y: B.y, w: rightW, h: B.h } : null;

    const total = dialH + sq + labH + condH;
    const sx = left.x + (left.w - sq) / 2;
    const sy = left.y + cp + (left.h - 2 * cp - total) / 2 + dialH;
    const sickW = clamp(sq * (m.nSick / m.N), L ? 18 : 10, sq - (L ? 18 : 10));
    const wellW = sq - sickW;
    const sickX = sx + wellW;
    const tpH = sq * (m.nTP / Math.max(1, m.nSick));
    const fpH = sq * (m.nFP / Math.max(1, m.nWell));
    const bar = { x: sx, y: sy + sq + labH + (L ? 22 : 12), w: sq, h: barH };

    // readout card: header, TP / FP chips, ratio, PPV pill (stacked); loupe card below when asked and room
    let post = right, loupe = null;
    const wTPc = tagW(`${T.tpLabel} ${m.nTP}`, fs), wFPc = tagW(`${T.fpLabel} ${m.nFP}`, fs);
    const chipsRow = Boolean(right) && wTPc + wFPc + 16 + 2 * cp <= right.w;
    const chipsH = L && has.posterior ? (chipsRow ? TH + 12 : 2 * TH + 24) : 0;
    const stackH = 2 * cp + hdrH + chipsH + (has.formula ? fracFs * 2.3 + 14 : 0) + (has.posterior ? tagH(pillFs) : 0);
    if (right && has.loupe && L && right.h - stackH - g >= 220) {
      post = { x: right.x, y: right.y, w: right.w, h: stackH };
      loupe = { x: right.x, y: right.y + stackH + g, w: right.w, h: right.h - stackH - g };
    }
    let items = null;
    if (post) {
      const cx = post.x + post.w / 2;
      const nItems = (L ? 1 : 0) + (chipsH ? 1 : 0) + (has.formula ? 1 : 0) + (has.posterior ? 1 : 0);
      const gap = nItems > 1 ? clamp((post.h - stackH) / (nItems + 1), 0, L ? 44 : 12) : 0;   // breathe in a tall card
      let y = post.y + cp + (post.h - stackH - gap * (nItems - 1)) / 2;
      items = { hdr: null, tp: null, fp: null, frac: null, pill: null };
      if (L) { items.hdr = [cx, y + hdrH / 2 - 4]; y += hdrH + gap; }
      if (chipsH) {
        if (chipsRow) {
          const x0 = cx - (wTPc + wFPc + 16) / 2;
          items.tp = [x0 + wTPc / 2, y + TH / 2]; items.fp = [x0 + wTPc + 16 + wFPc / 2, y + TH / 2];
        } else { items.tp = [cx, y + TH / 2]; items.fp = [cx, y + TH * 1.5 + 12]; }
        y += chipsH + gap;
      }
      if (has.formula) { items.frac = [cx, y + fracFs * 1.15]; y += fracFs * 2.3 + 14 + gap; }
      if (has.posterior) items.pill = [cx, y + tagH(pillFs) / 2];
    }
    const contour = [[sx, sy], [sx + sq, sy], [sx + sq, sy + tpH], [sickX, sy + tpH], [sickX, sy + fpH], [sx, sy + fpH]];
    const dialBox = { x: clamp(sickX + sickW / 2 - 80, left.x + 4, left.x + left.w - 164), y: sy - dialH, w: 160, h: Math.max(16, dialH - 8) };
    const parts = {
      square: { x: sx, y: sy, w: sq, h: sq },
      wellCol: { x: sx, y: sy, w: wellW, h: sq },
      sickCol: { x: sickX, y: sy, w: sickW, h: sq },
      tp: { x: sickX, y: sy, w: sickW, h: tpH },
      fn: { x: sickX, y: sy + tpH, w: sickW, h: sq - tpH },
      fp: { x: sx, y: sy, w: wellW, h: fpH },
      tn: { x: sx, y: sy + fpH, w: wellW, h: sq - fpH },
      posContour: { x: sx, y: sy, w: sq, h: Math.max(tpH, fpH), pts: contour },
      condBar: barH ? bar : { x: sx, y: sy + sq + 6, w: sq, h: 10 },
      ppvBar: { x: sx, y: barH ? bar.y : sy + sq + 6, w: Math.max(8, sq * m.ppv), h: barH || 10 },
      dial: L ? dialBox : { x: sickX - 12, y: Math.max(B.y, sy - 24), w: 24, h: Math.max(8, Math.min(24, sy - B.y)) },
      loupe: loupe || { x: sickX, y: sy, w: sickW, h: sq },
    };
    return {
      L, B, fs, TH, cp, hdrH, pillFs, fracFs, labH, sq, sx, sy, sickW, wellW, sickX, tpH, fpH, bar, contour,
      left, right, post, loupe, items, dialBox, parts,
    };
  }

  function drawMosaic(S, box, p, m, T, ctx, has, crop) {
    if (!has.population) return drawFlow(S, box, p, m, T, ctx, has, crop);   // posterior-only reads the same in both
    const G = mosaicGeom(box, m, T, ctx.lod, has);
    const K = kit(S, ctx.mute);
    const M = Ink.micro;
    const cP = ctx.palette.subject, cN = ctx.palette.opposer, cA = ctx.palette.answer, cC = ctx.palette.control;
    const L = G.L;
    const negA = lerp(1, 0.6, crop);
    const lit = seg(crop, 0.05, 1);
    const { sq, sx, sy, sickW, wellW, sickX, tpH, fpH } = G;

    keep(S, () => {
      K.ground(G.left, 41);
      if (G.post) K.ground(G.post, 46);
      if (G.loupe) K.ground(G.loupe, 45);
    });

    // TN: mute hatch only (absent / test-negative ground); FN: paper + hollow discs
    S.g({ a: negA }, () => {
      if (sq - fpH > 0.5) K.hatch(rectPts(sx, sy + fpH, wellW, sq - fpH), 'mute', 0.5);
    });
    keep(S, () => {
      if (fpH > 0.5) K.wash(rectPts(sx, sy, wellW, fpH), cN, 43);
      if (tpH > 0.5) K.wash(rectPts(sickX, sy, sickW, tpH), cP, 44);
    });

    // countable discs (dark-rimmed riso pips over the dimmed washes)
    const maxR = L ? 9 : 5;
    const usePip = L && m.nPos + m.nFN <= 480;
    const fpG = gridIn({ x: sx + 4, y: sy + 4, w: wellW - 8, h: fpH - 8 }, m.nFP, maxR);
    const tpG = gridIn({ x: sickX + 2, y: sy + 4, w: sickW - 4, h: tpH - 8 }, m.nTP, maxR);
    const fnG = gridIn({ x: sickX + 2, y: sy + tpH + 3, w: sickW - 4, h: sq - tpH - 6 }, m.nFN, maxR);
    const countable = (gr) => gr.pitch >= (L ? 5 : 3.2);
    keep(S, () => {
      if (countable(fpG)) K.discs(fpG.pts, fpG.r, cN, true, 1, 500, usePip);
      if (countable(tpG)) K.discs(tpG.pts, tpG.r, cP, true, 1, 700, usePip);
    });
    if (countable(fnG)) K.discs(fnG.pts, fnG.r, cP, false, negA, 900, usePip);

    // frame, condition split (c4), positive-set contour (dashed mute -> solid c3 as the crop lands)
    keep(S, () => {
      K.frame(sx, sy, sq, sq, 'ink', L ? 'guide' : 'fine');
      S.line(sickX, sy, sickX, sy + sq, { c: cC, w: M.w(S, 'guide'), wobble: 0 });
      if (lit > 0.01) {
        S.poly(G.contour, { c: cA, fill: null, w: M.w(S, 'mark'), a: lerp(0.4, 1, lit), sharp: true, wobble: 0, off: false, reg: true });
      } else {
        S.poly(G.contour, { c: 'mute', fill: null, w: M.w(S, 'guide'), dash: [10, 8], sharp: true, wobble: 0, off: false, reg: true });
      }
      if (L) {
        K.tag(G.dialBox.x + G.dialBox.w / 2, G.dialBox.y + G.dialBox.h / 2, `p = ${m.p.toFixed(2)}`, { math: true, c: cC, size: G.fs });
        const ly = sy + sq + G.labH / 2 + 4;
        K.label(sx + wellW / 2, ly, T.negativeLabel, { c: cN, size: G.fs });
        if (sickW >= tw(T.positiveLabel, G.fs) + 16) K.label(sickX + sickW / 2, ly, T.positiveLabel, { c: cP, size: G.fs });
        else K.label(sx + sq, ly, T.positiveLabel, { c: cP, size: G.fs, anchor: 'end', allowOverlap: false });
      }

      // conditional posterior strip below the square; crop bracket runs from the positive contour into it
      if (has.posterior && G.bar.h > 0) {
        K.bar(G.bar, m.ppv, cP, cN, lit);
        if (lit > 0.01) {
          K.frame(G.bar.x - 4, G.bar.y - 4, G.bar.w + 8, G.bar.h + 8, cA, 'mark', lit);
          if (has.tree) {
            const xr = sx + sq + (L ? 18 : 10);
            S.path([[sx + sq + 4, sy + Math.max(tpH, fpH)], [xr, sy + Math.max(tpH, fpH)], [xr, G.bar.y + G.bar.h / 2], [sx + sq + 8, G.bar.y + G.bar.h / 2]],
              { c: cA, w: M.w(S, 'guide'), dash: [9, 7], a: lit, wobble: 0 });
          }
        }
      }

      // readout card
      if (G.items) {
        const it = G.items;
        if (it.hdr) K.label(it.hdr[0], it.hdr[1], `${m.nPos} ${T.testLabel}`, { size: G.fs });
        if (it.tp) K.tag(it.tp[0], it.tp[1], `${T.tpLabel} ${m.nTP}`, { c: cP, size: G.fs });
        if (it.fp) K.tag(it.fp[0], it.fp[1], `${T.fpLabel} ${m.nFP}`, { c: cN, size: G.fs });
        if (it.frac) K.math(it.frac[0], it.frac[1], `\\dfrac{${m.nTP}}{${m.nPos}}`, G.fracFs);
        if (it.pill) K.tag(it.pill[0], it.pill[1], pctStr(m), { c: crop > 0.5 ? cA : cP, size: G.pillFs, live: lit > 0.01 ? lit : undefined });
      }

      // optional loupe: the condition-positive column re-counted large (TP filled, FN hollow) + its own ratio
      if (G.loupe) {
        const Lb = G.loupe;
        const gw = Lb.w * 0.55;
        const lg = gridIn({ x: Lb.x + G.cp, y: Lb.y + G.cp, w: gw - G.cp, h: Lb.h - 2 * G.cp }, m.nSick, 16);
        K.discs(lg.pts.slice(0, m.nTP), lg.r, cP, true, 1, 1100, lg.pts.length <= 320);
        K.discs(lg.pts.slice(m.nTP), lg.r, cP, false, 1, 1100 + m.nTP, lg.pts.length <= 320);
        const rx = Lb.x + gw + (Lb.w - gw) / 2;
        K.tag(rx, Lb.y + G.cp + G.TH / 2, `${m.nSick} ${T.positiveLabel}`, { c: cP, size: G.fs });
        K.math(rx, Lb.y + Lb.h / 2 + G.TH / 2, `\\dfrac{${m.nTP}}{${m.nSick}}`, Math.max(40, G.fracFs - 6));
      }
    });
    return G.parts;
  }

  // ======================================================================================
  // LOD s (0 text): a glyph of each layout
  // ======================================================================================
  function drawSmall(S, box, m, ctx, mode, crop) {
    const K = kit(S, true);
    const M = Ink.micro;
    const cP = ctx.palette.subject, cN = ctx.palette.opposer, cA = ctx.palette.answer, cC = ctx.palette.control;
    const negA = lerp(1, 0.3, crop);
    const sz = Math.min(box.w, box.h) * 0.84;
    const sx = box.x + (box.w - sz) / 2, sy = box.y + (box.h - sz) / 2;
    if (mode === 'mosaic') {
      const sw = clamp(sz * m.p, 6, sz - 6), ww = sz - sw;
      const hTP = sz * m.sens, hFP = sz * (1 - m.spec);
      S.g({ a: negA }, () => K.hatch(rectPts(sx, sy + hFP, ww, sz - hFP), 'mute', 0.45));
      K.wash(rectPts(sx, sy, ww, hFP), cN, 43, true);
      K.wash(rectPts(sx + ww, sy, sw, hTP), cP, 44, true);
      K.frame(sx, sy, sz, sz, 'ink', 'fine');
      S.line(sx + ww, sy, sx + ww, sy + sz, { c: cC, w: M.w(S, 'fine'), wobble: 0 });
      S.poly([[sx, sy], [sx + sz, sy], [sx + sz, sy + hTP], [sx + ww, sy + hTP], [sx + ww, sy + hFP], [sx, sy + hFP]],
        { c: crop > 0.05 ? cA : 'ink', fill: null, w: M.w(S, 'guide'), sharp: true, wobble: 0, off: false, reg: true });
      const sq = { x: sx, y: sy, w: sz, h: sz };
      return {
        square: sq, wellCol: { x: sx, y: sy, w: ww, h: sz }, sickCol: { x: sx + ww, y: sy, w: sw, h: sz },
        tp: { x: sx + ww, y: sy, w: sw, h: hTP }, fn: { x: sx + ww, y: sy + hTP, w: sw, h: sz - hTP },
        fp: { x: sx, y: sy, w: ww, h: hFP }, tn: { x: sx, y: sy + hFP, w: ww, h: sz - hFP },
        posContour: { x: sx, y: sy, w: sz, h: Math.max(hTP, hFP) }, condBar: { x: sx, y: sy + sz + 2, w: sz, h: 4 },
        ppvBar: { x: sx, y: sy + sz + 2, w: Math.max(4, sz * m.ppv), h: 4 }, dial: { x: sx + ww - 6, y: sy - 8, w: 12, h: 8 }, loupe: sq,
      };
    }
    // flow glyph: prior column -> two positive ribbons into a split posterior block; negatives sink into a hatch block
    const colX = box.x + box.w * 0.08, colW = box.w * 0.14, colY = box.y + box.h * 0.1, colH = box.h * 0.8;
    const hPos = Math.max(6, colH * 0.12);
    const q = { x: box.x + box.w * 0.62, y: box.y + box.h * 0.1, w: box.w * 0.3, h: box.h * 0.48 };
    const n = { x: q.x, y: box.y + box.h * 0.68, w: q.w, h: box.h * 0.22 };
    const qTP = Math.max(4, q.h * m.ppv);
    S.g({ a: negA }, () => {
      K.hatch(ribbon(colY + hPos + 4, colY + colH, n.y, n.y + n.h, colX + colW, n.x).pts, cN, 0.3);
      K.hatch(rectPts(n.x, n.y, n.w, n.h), cN, 0.45);
    });
    K.wash(ribbon(colY, colY + hPos, q.y, q.y + qTP, colX + colW, q.x).pts, cP, 55);
    K.wash(ribbon(colY + hPos + 4, colY + hPos + 14, q.y + qTP, q.y + q.h, colX + colW, q.x).pts, cN, 56);
    K.wash(rectPts(colX, colY, colW, hPos), cP, 57, true);
    K.wash(rectPts(q.x, q.y, q.w, qTP), cP, 61, true);
    K.wash(rectPts(q.x, q.y + qTP, q.w, q.h - qTP), cN, 62, true);
    K.frame(colX, colY, colW, colH, 'ink', 'fine');
    K.frame(q.x, q.y, q.w, q.h, crop > 0.05 ? cA : 'ink', 'fine');
    const qb = { x: q.x, y: q.y, w: q.w, h: q.h };
    return {
      square: qb, wellCol: { x: colX - 2, y: colY + hPos, w: colW + 2, h: colH - hPos }, sickCol: { x: colX, y: colY, w: colW, h: hPos },
      tp: { x: q.x, y: q.y, w: q.w, h: qTP }, fp: { x: q.x, y: q.y + qTP, w: q.w, h: q.h - qTP }, fn: n, tn: n,
      posContour: qb, condBar: { x: q.x, y: q.y + q.h + 2, w: q.w, h: 4 }, ppvBar: { x: q.x, y: q.y + q.h + 2, w: Math.max(4, q.w * m.ppv), h: 4 },
      dial: { x: colX, y: colY, w: colW, h: hPos }, loupe: qb,
    };
  }

  const spec = Ink.comp.define('bayesPopulation', {
    domain: 'stats',
    tags: ['bayes', 'ppv', 'base-rate', 'population', 'mosaic', 'flow'],
    summary: 'Bayes population, two reads: rare -> prior column, condition-hue ribbons, countable positive pip tray + stacked ratio + PPV pill; common -> unit-square crayon mosaic with countable discs and the conditional strip below. All copy from params.',
    driverParam: 'p',
    params: {
      p: 'number', prior: 'number', sens: 'number', tpr: 'number', spec: 'number', fpr: 'number',
      popCount: 'int', totalCount: 'int', crop: 'number', layout: 'string', parts: 'list',
      conditionLabel: 'string', positiveLabel: 'string', negativeLabel: 'string', testLabel: 'string', testNegLabel: 'string',
      tpLabel: 'string', fpLabel: 'string', fnLabel: 'string', tnLabel: 'string', unitLabel: 'string',
      showLoupe: 'bool', loupeCount: 'number', loupeLive: 'number', loupeAlpha: 'number', fillWithCrop: 'bool', pen: 'string',
    },
    defaults: Object.assign({
      p: 0.02, sens: 0.90, spec: 0.85, popCount: 1000, crop: 0, layout: 'auto', parts: DEFAULT_PARTS.slice(),
    }, LABELS),
    states: {
      rare: { p: 0.02, crop: 0 },
      cropped: { p: 0.02, crop: 1 },
      common: { p: 0.30, crop: 0 },
      commonCropped: { p: 0.30, crop: 1 },
    },
    parts: ['square', 'sickCol', 'wellCol', 'tp', 'fn', 'fp', 'tn', 'posContour', 'condBar', 'dial', 'loupe', 'ppvBar'],
    recompute(p) {
      return computeBayes(p);
    },
    draw(S, box, p, ctx) {
      const m = computeBayes(p);
      const mode = modeOf(p, m);
      const crop = clamp(num(p.crop, 0), 0, 1);
      const readouts = Object.assign({}, m, { layout: mode });
      if (ctx.lod === 's') return { parts: drawSmall(S, box, m, ctx, mode, crop), readouts };
      const T = labelsOf(p);
      const has = partsOf(p);
      const parts = mode === 'flow' ? drawFlow(S, box, p, m, T, ctx, has, crop) : drawMosaic(S, box, p, m, T, ctx, has, crop);
      return { parts, readouts };
    },
  });

  // Pure geometry hook so scenes can aim Ink.cue.camera at parts before drawing (no draw side effects).
  if (spec) {
    spec.geom = function (box, state, size) {
      const p = Object.assign({}, spec.defaults, state || {});
      const lod = size || 'l';
      const m = computeBayes(p);
      if (lod === 's') return {};
      const has = partsOf(p);
      const T = labelsOf(p);
      if (modeOf(p, m) === 'flow' || !has.population) return flowGeom(box, m, T, lod, has).parts;
      return mosaicGeom(box, m, T, lod, has).parts;
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
