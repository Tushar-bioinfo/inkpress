(function (global) {
  'use strict';
  // Lesson runtime v2: persistent semantic objects + beats of named verbs, compiled to one Ink scene.
  // Beats name a LAYOUT (hero | pair | row | calc | plot); the runtime places and scales every object.
  // draw(S, t) stays a pure function of (t, lesson.data). Spec format: lesson/README.md.
  const Ink = global.Ink;
  const L = Ink.lmath;
  if (!L) throw new Error('lesson.js needs engine/lmath.js loaded first');

  // Pacing (seconds), sized for a learner.
  const P = { lead: 1.6, move: 0.9, fade: 0.5, end: 1.6, qIn: 0.5, think: 4 };
  const HOLD = 1.1;
  const DUR = {
    enter: 1.0, zoomIn: 1.8, zoomOut: 1.8, focusRow: 0.8, focusCol: 0.8, focusCell: 0.8,
    dotUnroll: null, addBias: 2.6, activate: 3.8, fanOut: null, morph: 3.0, knob: null, wait: 1, think: P.think,
  };
  const HOLDS = { focusRow: 1.5, focusCol: 1.5, focusCell: 1.5, dotUnroll: 1.3, addBias: 1.6, activate: 1.6, morph: 1.4, zoomIn: 0.9, zoomOut: 0.6, enter: 0.9, think: 0, fanOut: 0.6 };
  const TERM = 1.6, COLLAPSE = 1.3;
  const STAGE = { x0: 130, x1: 1790, y0: 215, y1: 965 };
  const MAC = { c1: '\\ca', c2: '\\cb', c3: '\\cc', c4: '\\cd', mute: '\\mu' };
  const tex = (c, s) => (MAC[c] ? `${MAC[c]}{${s}}` : `{${s}}`);
  const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
  const cl01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const seg = (p, a, b) => cl01((p - a) / (b - a));
  const lerp = (a, b, p) => a + (b - a) * p;
  const fmt = (v) => L.fmt(v, 2);
  const roleW = (str, size) => String(str).length * size * 0.68;
  const words = (s) => String(s || '').trim().split(/\s+/).filter(Boolean).length;

  Ink._lessons = Ink._lessons || {};
  Ink.lessons = () => Object.keys(Ink._lessons);
  Ink.lesson = function (spec) {
    if (typeof spec === 'string') return Ink._lessons[spec];
    const les = spec.beats && spec.beats.some((b) => b.shot) ? compileFilm(spec) : compile(spec);
    Ink._lessons[spec.id] = les;
    return les;
  };

  // ---------- compile ----------
  function compile(spec) {
    const les = { id: spec.id, spec, data: JSON.parse(JSON.stringify(spec.data)), manual: {}, knobs: spec.knobs || [], warnings: [] };
    const lay = spec.layer || {};
    const objs = spec.objects;
    for (const id in objs) objs[id].id = id;

    // Values: data plus what the runtime derives for the layer (z = W x + b, h = act(z)).
    les.values = function (d) {
      const v = { ...d };
      if (lay.W && lay.x && v[lay.W] && v[lay.x]) {
        const m = L.matvec(v[lay.W], v[lay.x]);
        v._dots = m.rows;
        v[lay.z || 'z'] = lay.b ? L.add(m.y, v[lay.b]) : m.y;
        v[lay.h || 'h'] = L.map(v[lay.z || 'z'], L.act[lay.act || 'relu']);
      }
      return v;
    };
    const parseBind = (b) => { const m = /^(\w+)\[(\d+)\](?:\[(\d+)\])?$/.exec(b); return [m[1], +m[2], m[3] ? +m[3] : 0]; };
    les.knobs.forEach((k) => { k.path = parseBind(k.bind); k.base = les.data[k.path[0]][k.path[1]][k.path[2]]; });
    les.knob = (id) => les.knobs.find((k) => k.id === id);
    les.setKnob = (id, val) => { les.manual[id] = val; };
    les.resetKnobs = () => { les.manual = {}; };

    const V0 = les.values(les.data);
    const archIds = Object.keys(objs).filter((id) => objs[id].kind === 'arch');
    const archPose = {};
    for (const a of archIds) archPose[a] = solveLayout({ layout: 'hero', show: [a] }, objs, V0, les).at[a];

    const audioTimings = spec.audioTimings || (typeof window !== 'undefined' && window.__inkAudioTimings && window.__inkAudioTimings[spec.id]) || null;
    let t = 0;
    les.beats = spec.beats.map((b, k) => {
      if (words(b.q) > 8) les.warnings.push(`beat ${k + 1}: question has ${words(b.q)} words (max 8)`);
      if (words(b.say) > 14) throw new Error(`lesson ${spec.id} beat ${k + 1}: say has ${words(b.say)} words (max 14)`);
      const beat = { k, name: b.name || 'beat ' + (k + 1), q: b.q || '', say: b.say || '', t0: t, steps: [], spec: b, layout: b.layout || 'hero' };
      const sol = solveLayout(b, objs, V0, les, k);
      beat.at = sol.at;
      beat.work = sol.work;
      // a think stop goes right before the first step whose verb is think.reveal
      const raw = (b.do || []).slice();
      if (b.think) {
        const i = raw.findIndex((r) => r[0] === b.think.reveal);
        raw.splice(i < 0 ? raw.length : i, 0, ['think', b.think.q]);
      }
      let s = t + P.lead;
      for (const r of raw) {
        const st = parseStep(r, lay, les);
        st.beat = k; st.t0 = s; st.t1 = s + st.dur;
        beat.steps.push(st);
        s = st.t1 + st.hold;
      }
      beat.t1 = s + P.end - HOLD * 0.5;
      const atMin = audioTimings && audioTimings[k] && audioTimings[k].minDur;
      if (typeof atMin === 'number' && beat.t1 - beat.t0 < atMin) {
        beat.t1 = beat.t0 + atMin;
      }
      t = beat.t1;
      const th = beat.steps.find((x) => x.verb === 'think');
      beat.pauses = th ? [th.t0 + 1.0] : [];
      return beat;
    });
    les.dur = t;

    // Zoom objects take their hero pose; default zoom targets / sources; events per object.
    les.beats.forEach((beat, k) => {
      const prev = k > 0 ? les.beats[k - 1].atEnd : {};
      for (const st of beat.steps) {
        if (st.verb !== 'zoomIn' && st.verb !== 'zoomOut') continue;
        beat.at[st.arch] = beat.at[st.arch] || archPose[st.arch];
      }
      const enteredBy = {};
      for (const st of beat.steps) for (const id of st.enters) enteredBy[id] = st;
      for (const st of beat.steps) {
        if (st.verb === 'zoomIn' && !st.enters.length) st.enters = Object.keys(beat.at).filter((id) => id !== st.arch && !enteredBy[id] && !prev[id]);
        if (st.verb === 'zoomIn' && st.enters.length) for (const id of Object.keys(beat.at)) if (id !== st.arch && !enteredBy[id] && prev[id] && st.args[1] == null && beat.steps.some((x) => x.verb === 'zoomOut' && x.t0 < st.t0)) st.enters.push(id);
        if (st.verb === 'zoomOut' && !st.exits.length) st.exits = [...new Set([...Object.keys(prev), ...Object.keys(beat.at)])].filter((id) => id !== st.arch && !(enteredBy[id] && enteredBy[id].t0 < st.t0));
      }
      beat.ev = {};
      for (const st of beat.steps) {
        for (const id of st.enters) (beat.ev[id] = beat.ev[id] || []).push({ st, kind: 'in' });
        for (const id of st.exits) (beat.ev[id] = beat.ev[id] || []).push({ st, kind: 'out' });
      }
      beat.atEnd = {};
      for (const id in beat.at) {
        const ev = beat.ev[id];
        if (!ev || ev[ev.length - 1].kind === 'in') beat.atEnd[id] = beat.at[id];
      }
    });
    les.beatAt = (tt) => { for (const b of les.beats) if (tt < b.t1) return b; return les.beats[les.beats.length - 1]; };
    les.warnings.forEach((w) => typeof console !== 'undefined' && console.warn('lesson: ' + w));

    les.scene = Ink.scene({
      id: 'lesson-' + spec.id, dur: les.dur, seed: spec.seed || 7, layout: 'solo', title: null,
      heroBox: { x: 330, y: 240, w: 1260, h: 680 },
      draw(S, tt) { drawFrame(S, tt, les); },
    });
    return les;
  }

  // ---------- layout solver ----------
  // Every object knows its box {l, r, t, b} around its origin at scale 1. Layouts fit groups into
  // stage regions with one scale >= 1 (so 34 px text stays >= 34 px) and <= a cap.
  function boxOf(o, V) {
    switch (o.kind) {
      case 'op': return { l: 34, r: 34, t: 36, b: 36 };
      case 'tensor': {
        const g = tgeo(o, V[o.of]);
        const below = (roleW(o.role || '', 34) + 70) / 2;
        let l = g.w / 2 + 14 + (o.rows ? 64 : 0);
        if (o.rowRole) l = Math.max(l, g.w / 2 + 32 + roleW(o.rowRole, 34));
        let t = g.h / 2 + 6;
        if (o.cols || o.rowRole) t += 52;
        if (o.colRole) t += 54;
        return { l: Math.max(l, below), r: Math.max(g.w / 2 + 14, below), t, b: g.h / 2 + 6 + 134 };
      }
      case 'pixels': { const n = L.flat(V[o.of]).length, w = n * 150 + (n - 1) * 26; return { l: w / 2, r: w / 2, t: 135, b: 215 }; }
      case 'arch': { const n = o.blocks.length, span = n * ARCH.bw + (n - 1) * ARCH.gap; return { l: span / 2, r: span / 2, t: ARCH.bh / 2 + 10, b: ARCH.bh / 2 + 80 }; }
      case 'neuron': return { l: 230, r: 330, t: 180, b: 180 };
      case 'plot': return { l: (o.w || 440) / 2 + 40, r: (o.w || 440) / 2 + 100, t: (o.h || 330) / 2 + 95, b: (o.h || 330) / 2 + 55 };
      case 'plane': return { l: (o.w || 440) / 2 + 20, r: (o.w || 440) / 2 + 100, t: (o.h || 330) / 2 + 75, b: (o.h || 330) / 2 + 55 };
      case 'eq': { const w = texW(o.tex, o.size || 72); return { l: w / 2, r: w / 2, t: (o.size || 72) * 0.7, b: (o.size || 72) * 0.7 }; }
      default: return { l: 150, r: 150, t: 150, b: 150 };
    }
  }
  function texW(s, size) {
    const g = s.replace(/\\(times|cdot|to|frac|max|min|dfrac)/g, 'x').replace(/\\[a-z]+/gi, '').replace(/[{}_^ ]/g, '').replace(/\.shape/g, 'xxx').replace(/\.\d/g, 'xxxx');
    return g.length * size * 0.56;
  }
  // A row of entries (id, operator string, or [sub-row]); returns items with x offsets and the row box.
  function measureRow(entries, objs, V, gap) {
    const items = [];
    let x = 0, t = 0, b = 0;
    entries.forEach((it, i) => {
      if (Array.isArray(it)) {
        const sub = measureRow(it, objs, V, 36);
        if (i) x += gap;
        sub.items.forEach((s) => items.push({ ...s, dx: x + s.dx }));
        x += sub.w; t = Math.max(t, sub.t); b = Math.max(b, sub.b);
        return;
      }
      let id = it;
      if (!objs[it]) {
        id = 'op:' + it + ':' + (entries[i + 1] || 'end');
        objs[id] = objs[id] || { kind: 'op', tex: it, id };
      }
      const bx = boxOf(objs[id], V);
      if (i) x += Array.isArray(entries[i - 1]) ? 150 : gap;
      items.push({ id, dx: x + bx.l });
      x += bx.l + bx.r; t = Math.max(t, bx.t); b = Math.max(b, bx.b);
    });
    return { items, w: x, t, b };
  }
  function fit(row, reg, sMax, les, what) {
    const rw = reg.x1 - reg.x0, rh = reg.y1 - reg.y0, H = row.t + row.b;
    let s = Math.min(rw / row.w, rh / H, sMax);
    if (s < 1) { les.warnings.push(`${what}: needs ${Math.round(row.w)}x${Math.round(H)} px, region ${Math.round(rw)}x${Math.round(rh)} (kept scale 1)`); s = 1; }
    const x0 = (reg.x0 + reg.x1) / 2 - (row.w * s) / 2;
    const y = (reg.y0 + reg.y1) / 2 + ((row.t - row.b) / 2) * s;
    const at = {};
    for (const it of row.items) at[it.id] = { x: x0 + it.dx * s, y, s };
    return { at, s, box: { x0, x1: x0 + row.w * s, y0: y - row.t * s, y1: y + row.b * s } };
  }
  function solveLayout(b, objs, V, les, k) {
    const what = `beat ${k != null ? k + 1 : '-'} (${b.layout})`;
    const show = b.show || [];
    const out = { at: {} };
    const put = (r) => Object.assign(out.at, r.at);
    switch (b.layout || 'hero') {
      case 'hero': put(fit(measureRow(show, objs, V, 36), STAGE, 1.5, les, what)); break;
      case 'pair': put(fit(measureRow(show.map((g) => (Array.isArray(g) ? g : [g])), objs, V, 36), STAGE, 1.5, les, what)); break;
      case 'row': {
        // equation row auto-fit to about 80 % of the stage width, extra equations stacked under it
        const row = measureRow(show, objs, V, 36);
        const below = (b.below || []).map((id) => ({ id, bx: boxOf(objs[id], V) }));
        const H = row.t + row.b + below.reduce((s, e) => s + 40 + e.bx.t + e.bx.b, 0);
        const W = Math.max(row.w, ...below.map((e) => e.bx.l + e.bx.r));
        const reg = { x0: 192, x1: 1728, y0: STAGE.y0, y1: STAGE.y1 };
        let s = Math.min((reg.x1 - reg.x0) / W, (reg.y1 - reg.y0) / H, 1.4);
        if (s < 1) { les.warnings.push(`${what}: needs ${Math.round(W)}x${Math.round(H)} px (kept scale 1)`); s = 1; }
        let y = (reg.y0 + reg.y1) / 2 - (H * s) / 2;
        const x0 = 960 - (row.w * s) / 2;
        for (const it of row.items) out.at[it.id] = { x: x0 + it.dx * s, y: y + row.t * s, s };
        y += (row.t + row.b) * s;
        for (const e of below) { y += 40 * s; out.at[e.id] = { x: 960, y: y + e.bx.t * s, s }; y += (e.bx.t + e.bx.b) * s; }
        break;
      }
      case 'calc': {
        // operands band on top (left), worked line under it, readout or plot on the right
        let left = { ...STAGE };
        if (b.side) {
          const sb = boxOf(objs[b.side], V);
          const sw = Math.min(600, Math.max(300, sb.l + sb.r + 40));
          const side = { x0: STAGE.x1 - sw, x1: STAGE.x1, y0: STAGE.y0 + 40, y1: STAGE.y1 };
          put(fit(measureRow([b.side], objs, V, 36), side, 1.5, les, what + ' side'));
          left = { ...STAGE, x1: STAGE.x1 - sw - 40 };
        }
        const band = fit(measureRow(show, objs, V, 24), { ...left, y1: 632 }, 1.35, les, what + ' band');
        put(band);
        out.work = { x0: left.x0, x1: left.x1, y0: Math.max(band.box.y1 + 14, 600), y1: STAGE.y1 };
        break;
      }
      case 'plot': {
        // plot hero on the right, its source row small on the left
        const src = measureRow(show, objs, V, 36);
        const lw = Math.min(0.56 * (STAGE.x1 - STAGE.x0), src.w * 1.15 + 40);
        const r = fit(src, { ...STAGE, x1: STAGE.x0 + lw }, 1.3, les, what + ' source');
        put(r);
        out.knobAt = [(r.box.x0 + r.box.x1) / 2, Math.min(STAGE.y1 - 40, r.box.y1 + 70)];
        put(fit(measureRow([b.hero], objs, V, 36), { ...STAGE, x0: STAGE.x0 + lw + 40 }, 1.5, les, what + ' hero'));
        break;
      }
      default: throw new Error(`lesson: unknown layout "${b.layout}"`);
    }
    for (const id in b.at || {}) { const p = b.at[id]; out.at[id] = { x: p[0], y: p[1], s: p[2] || 1 }; } // escape hatch
    if (out.knobAt) out.at._knobAt = { x: out.knobAt[0], y: out.knobAt[1], s: 1, virtual: true };
    return out;
  }

  // ---------- steps ----------
  function parseStep(raw, lay, les) {
    const [verb, ...rest] = raw;
    const opt = rest.length && typeof rest[rest.length - 1] === 'object' && !Array.isArray(rest[rest.length - 1]) ? rest.pop() : {};
    const sp = opt.speed || 1;
    if (DUR[verb] === undefined) throw new Error(`lesson: unknown verb "${verb}"`);
    const st = { verb, args: rest, opt, enters: [], exits: [], hold: (opt.hold != null ? opt.hold : HOLDS[verb] != null ? HOLDS[verb] : HOLD) / Math.sqrt(sp) };
    const ids = (v) => (Array.isArray(v) ? v : [v]);
    const nIn = les.data[lay.x] ? les.data[lay.x].length : 3;
    switch (verb) {
      case 'enter': st.enters = ids(rest[0]); break;
      case 'zoomIn': { const [a, blk] = rest[0].split('.'); st.arch = a; st.block = blk; st.exits = [a]; st.enters = rest[1] ? ids(rest[1]) : []; break; }
      case 'zoomOut': { const [a, blk] = rest[0].split('.'); st.arch = a; st.block = blk; st.enters = [a]; st.exits = rest[1] ? ids(rest[1]) : []; break; }
      case 'morph': st.from = rest[0]; st.to = rest[1]; st.enters = [rest[1]]; break;
      case 'dotUnroll': st.row = rest[0]; st.n = nIn; st.dur = (nIn * TERM + COLLAPSE) / sp; break;
      case 'fanOut': st.n = opt.n || 10; st.dur = (1.6 + st.n * 0.42 + 2.0) / sp; break;
      case 'knob': st.knob = rest[0]; st.keys = rest[1]; st.dur = st.keys[st.keys.length - 1][0]; break;
      case 'wait': st.dur = rest[0] || 1; break;
      case 'think': st.q = rest[0]; break;
      default: st.row = rest[0];
    }
    if (st.dur == null) st.dur = (DUR[verb] || 1) / sp;
    return st;
  }

  // ---------- frame ----------
  function drawFrame(S, t, les) {
    if (typeof S.focus === 'function') S.focus({ dim: 1 });
    const beat = les.beatAt(t);
    const u = t - beat.t0;
    const prevBeat = beat.k > 0 ? les.beats[beat.k - 1] : null;
    const prev = prevBeat ? prevBeat.atEnd : {};
    const d = dataAt(les, t, beat);
    const V = les.values(d);
    const ctx = { S, t, u, les, beat, prev, V, d, objs: les.spec.objects, lay: les.spec.layer || {}, pose: {} };

    const ids = new Set([...Object.keys(prev), ...Object.keys(beat.at)].filter((id) => !(beat.at[id] || prev[id]).virtual));
    const pm = ease(seg(u, 0, P.move));
    for (const id of ids) {
      const a = prev[id], b = beat.at[id];
      const ev = beat.ev[id];
      // an object that first leaves by a zoom stays put until it has left
      if (a && b && ev && ev[0].kind === 'out') ctx.pose[id] = t < ev[0].st.t1 ? a : b;
      else ctx.pose[id] = a && b ? { x: lerp(a.x, b.x, pm), y: lerp(a.y, b.y, pm), s: lerp(a.s, b.s, pm) } : (b || a);
    }
    ctx.focus = focusAt(ctx);
    const fan = beat.steps.find((s) => s.verb === 'fanOut');
    ctx.hideAll = fan ? cl01(seg(t, fan.t0, fan.t0 + 0.5) - seg(t, fan.t1 - 0.9, fan.t1)) : 0;

    const order = [...ids].sort((p, q) => (ctx.objs[p].kind === 'arch' ? -1 : 0) - (ctx.objs[q].kind === 'arch' ? -1 : 0));
    for (const id of order) {
      const o = ctx.objs[id];
      if (!o) throw new Error(`lesson: unknown object "${id}"`);
      const vis = visibility(ctx, id, !!prev[id], !!beat.at[id]);
      if (!vis || vis.a <= 0.01) continue;
      ctx.vis = vis;
      S.g({ x: vis.x, y: vis.y, scale: vis.s, a: vis.a }, () => DRAW[o.kind](S, o, ctx, vis.draw));
    }
    ctx.vis = null;

    // A plane folded in an earlier beat keeps showing z (ghost) and h, live with the data.
    const planeSteps = beat.steps.filter((s) => (s.verb === 'morph' && s.to === 'plane') || (s.verb === 'activate' && s.row === 'plane'));
    ctx.folding = planeSteps.some((s) => s.verb === 'activate' && t >= s.t0);
    if (beat.at.plane && !planeSteps.length && les.beats.some((b) => b.k < beat.k && b.steps.some((s) => s.verb === 'activate' && s.row === 'plane'))) {
      const vis = visibility(ctx, 'plane', !!prev.plane, true);
      if (vis && vis.a > 0.01) S.g({ a: vis.a }, () => foldPlane(S, {}, 1, ctx));
    }

    const drawOv = (bt, alpha) => {
      const zo = bt.steps.find((s) => s.verb === 'zoomOut');
      for (const st of bt.steps) {
        if (t < st.t0 || !OVER[st.verb]) continue;
        const p = cl01((t - st.t0) / st.dur);
        let a = alpha;
        if (zo && st !== zo && bt === beat && st.t0 < zo.t0) a *= 1 - S.tw(t, zo.t0, zo.t0 + 0.4);
        if (a > 0.01) S.g({ a }, () => OVER[st.verb](S, st, p, ctx));
      }
    };
    if (prevBeat && u < 0.45) drawOv(prevBeat, 1 - u / 0.45);
    drawOv(beat, 1);

    // Question line: the beat's question, or the think question once a think stop starts.
    S.g({ dim: false }, () => {
      const th = beat.steps.find((s) => s.verb === 'think' && t >= s.t0);
      const qa = S.tw(u, 0.3, 0.3 + P.qIn, 'out');
      if (prevBeat && u < 0.3 && prevBeat.q) S.label(960, 158, lastQ(prevBeat), { size: 44, font: 'display', a: 1 - u / 0.3, id: 'q-old' });
      if (th) {
        const k = S.tw(t, th.t0, th.t0 + 0.6, 'out');
        if (k < 1) S.label(960, 158, beat.q, { size: 44, font: 'display', a: qa * (1 - k), id: 'q' });
        S.label(960, 158 + (1 - k) * 14, th.q, { size: 44, font: 'display', c: 'c3', a: k, id: 'q-think' });
      } else if (beat.q && qa > 0.01) S.label(960, 158 + (1 - qa) * 14, beat.q, { size: 44, font: 'display', a: qa, id: 'q' });
    });
  }
  const lastQ = (b) => { const th = b.steps.find((s) => s.verb === 'think'); return th ? th.q : b.q; };

  function dataAt(les, t, beat) {
    const d = JSON.parse(JSON.stringify(les.data));
    for (const k of les.knobs) {
      let v = k.base;
      const st = beat.steps.find((s) => s.verb === 'knob' && s.knob === k.id && t >= s.t0);
      if (st && les.manual[k.id] == null) v = keyAt(st.keys, t - st.t0);
      if (les.manual[k.id] != null) v = les.manual[k.id];
      d[k.path[0]][k.path[1]][k.path[2]] = v;
    }
    return d;
  }
  function keyAt(keys, u) {
    if (u <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (u <= keys[i][0]) return lerp(keys[i - 1][1], keys[i][1], ease((u - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])));
    }
    return keys[keys.length - 1][1];
  }

  // Where an object is and how visible, from this beat's enter / exit events (in time order).
  function visibility(ctx, id, inPrev, inCur) {
    const { t, u, beat, pose } = ctx;
    const pz = pose[id];
    const v = { x: pz.x, y: pz.y, s: pz.s, a: 1, draw: 1 };
    const ev = beat.ev[id] || [];
    if (!ev.length) {
      if (!inCur) v.a = 1 - seg(u, 0, P.fade);
      else if (!inPrev) { v.a = seg(u, 0, 0.6); v.draw = ease(seg(u, 0, 0.9)); }
    } else {
      let cur = null;
      for (const e of ev) if (t >= e.st.t0) cur = e;
      if (!cur) { if (ev[0].kind === 'in' && !inPrev) return null; }
      else {
        const st = cur.st, p = cl01((t - st.t0) / st.dur);
        if (cur.kind === 'in') {
          if (st.verb === 'enter') { v.a = seg(p, 0, 0.35); v.draw = ease(p); v.s *= lerp(0.94, 1, ease(seg(p, 0, 0.5))); }
          else if (st.verb === 'zoomIn') {
            const bb = archBlockBox(ctx, st.arch, st.block);
            const cam = Ink.tourCamera(bb, ease(0.55), { eased: true });
            const c0 = [cam.tx + cam.scale * (bb.x + bb.w / 2), cam.ty + cam.scale * (bb.y + bb.h / 2)];
            const e = ease(seg(p, 0.5, 1));
            v.x = lerp(c0[0], pz.x, e); v.y = lerp(c0[1], pz.y, e); v.s = lerp(0.55 * pz.s, pz.s, e);
            v.a = seg(p, 0.5, 0.8);
          } else if (st.verb === 'zoomOut') {
            const bb = archBlockBox(ctx, id, st.block);
            const cam = Ink.tourCamera(bb, 1 - ease(p), { eased: true });
            v.x = cam.tx + cam.scale * pz.x; v.y = cam.ty + cam.scale * pz.y; v.s = cam.scale * pz.s; v.a = seg(p, 0.3, 0.8);
          } else if (st.verb === 'morph') { v.draw = ease(seg(p, 0, 0.35)); v.a = seg(p, 0, 0.2); }
        } else {
          if (st.verb === 'zoomIn') {
            const bb = archBlockBox(ctx, id, st.block);
            const cam = Ink.tourCamera(bb, ease(p), { eased: true });
            v.x = cam.tx + cam.scale * pz.x; v.y = cam.ty + cam.scale * pz.y; v.s = cam.scale * pz.s; v.a = 1 - seg(p, 0.2, 0.5);
          } else if (st.verb === 'zoomOut') {
            const bb = archBlockBox(ctx, st.arch, st.block);
            const e = ease(seg(p, 0, 0.75));
            v.x = lerp(pz.x, bb.x + bb.w / 2, e); v.y = lerp(pz.y, bb.y + bb.h / 2, e); v.s = lerp(pz.s, 0.2, e); v.a = 1 - seg(p, 0.08, 0.35);
          }
        }
      }
    }
    v.a *= 1 - ctx.hideAll;
    return v;
  }

  // ---------- focus ----------
  // Focus = {id, row?, col?} plus links: W row i <-> b_i, z_i, h_i, neuron i; W col j <-> x_j, input j.
  function focusAt(ctx) {
    const { t, beat, lay } = ctx;
    let f = null;
    for (const st of beat.steps) {
      if (t < st.t0) break;
      const p = cl01((t - st.t0) / st.dur), k = S0(t - st.t0);
      switch (st.verb) {
        case 'focusRow': f = { row: st.args[1], id: st.args[0], k }; break;
        case 'focusCol': f = { col: st.args[1], id: st.args[0], k }; break;
        case 'focusCell': f = { row: st.args[1], col: st.args[2], id: st.args[0], k }; break;
        case 'dotUnroll': { const pt = p * (st.n * TERM + COLLAPSE); const j = Math.min(st.n - 1, Math.floor(pt / TERM)); f = pt < st.n * TERM ? { row: st.row, col: j, id: lay.W, pair: true, k: 1 } : { row: st.row, id: lay.W, k: 1 }; break; }
        case 'addBias': case 'activate': if (typeof st.row === 'number') f = { row: st.row, id: lay.W, k: 1, quiet: st.verb === 'activate' }; break;
        case 'zoomOut': case 'zoomIn': case 'morph': case 'fanOut': f = null; break;
        default:
      }
    }
    if (f && ctx.beat.layout === 'calc') f.slice = true;
    return f;
  }
  const S0 = (u) => cl01(u / 0.4);

  function litCell(ctx, id, i, j) {
    const f = ctx.focus, lay = ctx.lay;
    if (!f || f.all) return 1;
    const dim = lerp(1, f.slice ? 0.16 : 0.28, f.k);
    if (f.id === lay.W && id !== lay.W) {
      if (f.col != null && id === lay.x) return i === f.col ? 1 : f.row != null ? lerp(1, 0.55, f.k) : dim;
      if (f.row != null && f.col == null && id === lay.x) return 1;
      if (f.row != null && [lay.b, lay.z, lay.h].includes(id)) return i === f.row ? 1 : dim;
      return f.quiet ? 1 : dim;
    }
    if (id !== f.id) return f.quiet ? 1 : dim;
    const okR = f.row == null || i === f.row, okC = f.col == null || j === f.col;
    if (f.pair) return okR && okC ? 1 : okR ? lerp(1, 0.55, f.k) : dim;
    return okR && okC ? 1 : dim;
  }

  // Cells filled so far (blank tensors) and cells still waiting for a morph flight.
  function cellShown(ctx, o, i) {
    const { t, les, beat } = ctx;
    for (const st of beat.steps) {
      if (st.verb === 'morph' && st.to === o.id) return S0((t - (st.t0 + st.dur * (0.56 + i * 0.16))) * 2.5);
    }
    if (!o.blank) return 1;
    let best = 0;
    for (const b of les.beats) {
      if (b.t0 > t) break;
      for (const st of b.steps) {
        let land = null;
        if (st.verb === 'addBias' && st.row === i && o.id === (ctx.lay.z || 'z')) land = st.t0 + st.dur * 0.92;
        if (st.verb === 'activate' && st.row === i && o.id === (ctx.lay.h || 'h')) land = st.t0 + st.dur * (ctx.pose[o.id] && b === beat ? 0.95 : 0.6);
        if (st.verb === 'activate' && st.row === 'plane' && o.id === (ctx.lay.h || 'h')) land = st.t0 + st.dur * 0.8;
        if (land != null && t >= land) best = Math.max(best, S0((t - land) * 2.5));
      }
    }
    return best;
  }

  // ---------- geometry ----------
  function tgeo(o, v) {
    const n = v.length, m = v[0].length, cw = o.cw || 118, ch = o.ch || 66, w = m * cw, h = n * ch;
    return { n, m, cw, ch, w, h, cell: (i, j) => [-w / 2 + cw * (j + 0.5), -h / 2 + ch * (i + 0.5)] };
  }
  function cellPos(ctx, id, i, j) {
    const o = ctx.objs[id], pz = ctx.pose[id];
    if (!pz) return null;
    const g = tgeo(o, ctx.V[o.of]);
    const [cx, cy] = g.cell(i, j || 0);
    return [pz.x + cx * pz.s, pz.y + cy * pz.s];
  }
  const ARCH = { bw: 280, bh: 260, gap: 140 };
  function archBlockBox(ctx, archId, blk) {
    const o = ctx.objs[archId];
    const pz = ctx.beat.at[archId] || ctx.pose[archId] || { x: 960, y: 540, s: 1 };
    const k = Math.max(0, o.blocks.findIndex((b) => b.id === blk));
    const n = o.blocks.length, span = n * ARCH.bw + (n - 1) * ARCH.gap;
    const cx = pz.x + (-span / 2 + ARCH.bw / 2 + k * (ARCH.bw + ARCH.gap)) * pz.s;
    return { x: cx - (ARCH.bw / 2) * pz.s, y: pz.y - (ARCH.bh / 2) * pz.s, w: ARCH.bw * pz.s, h: ARCH.bh * pz.s };
  }
  const shapeTex = (v) => `${v.length}{\\times}${v[0].length}`;
  const tone = (v) => (v < 0.25 ? 'tone1' : v < 0.5 ? 'tone2' : v < 0.75 ? 'tone3' : 'tone4');

  function fly(S, a, b, p, str, c, size, lift) {
    if (!a || !b || p <= 0 || p >= 1) return;
    const e = ease(p);
    S.label(lerp(a[0], b[0], e), lerp(a[1], b[1], e) - Math.sin(Math.PI * e) * (lift || 50), str, { font: 'num', size: size || 44, c, a: seg(p, 0, 0.1) });
  }

  // ---------- objects ----------
  const DRAW = {
    op(S, o) { S.math(0, 0, o.tex, { size: 60, c: 'ink' }); },

    tensor(S, o, ctx, dr) {
      const v = ctx.V[o.of];
      const g = tgeo(o, v);
      const x0 = -g.w / 2 - 14, x1 = g.w / 2 + 14, y0 = -g.h / 2 - 6, y1 = g.h / 2 + 6;
      const br = { c: 'ink', w: 'mark', draw: dr };
      S.line(x0 + 16, y0, x0, y0, br); S.line(x0, y0, x0, y1, br); S.line(x0, y1, x0 + 16, y1, br);
      S.line(x1 - 16, y0, x1, y0, br); S.line(x1, y0, x1, y1, br); S.line(x1, y1, x1 - 16, y1, br);
      const f = ctx.focus, lay = ctx.lay;
      if (f && f.k > 0.05 && !f.all && !f.quiet) {
        let band = null;
        if (f.id === o.id && f.row != null && !f.pair) band = [-g.w / 2, g.cell(f.row, 0)[1] - g.ch / 2, g.w, g.ch];
        else if (f.id === o.id && f.col != null && f.row == null) band = [g.cell(0, f.col)[0] - g.cw / 2, -g.h / 2, g.cw, g.h];
        else if (f.id === o.id && f.pair) band = [g.cell(0, f.col)[0] - g.cw / 2, g.cell(f.row, 0)[1] - g.ch / 2, g.cw, g.ch];
        else if (f.id === lay.W && f.col != null && o.id === lay.x) band = [-g.w / 2, g.cell(f.col, 0)[1] - g.ch / 2, g.w, g.ch];
        else if (f.id === lay.W && f.row != null && f.col == null && [lay.b, lay.z, lay.h].includes(o.id)) band = [-g.w / 2, g.cell(f.row, 0)[1] - g.ch / 2, g.w, g.ch];
        if (band) S.rect(band[0] + 4, band[1] + 4, band[2] - 8, band[3] - 8, { c: o.c === 'ink' ? 'c3' : o.c, w: 'guide', fill: 'solid', fc: 'paper2', r: 10, draw: f.k, off: false });
      }
      for (let i = 0; i < g.n; i++) {
        for (let j = 0; j < g.m; j++) {
          const [cx, cy] = g.cell(i, j);
          const shown = cellShown(ctx, o, i) * cl01(dr * 1.6 - 0.5);
          const lit = litCell(ctx, o.id, i, j);
          if (shown > 0.01) S.label(cx, cy, fmt(v[i][j]), { font: 'num', size: 44, c: o.c, a: shown * lit, preserveCase: true });
          if (shown < 0.99 && o.blank) S.label(cx, cy, '?', { size: 40, c: 'mute', a: (1 - shown) * dr * lit });
        }
      }
      const la = cl01(dr * 2 - 1);
      if (la < 0.01) return;
      const rowLit = (i) => (f && f.row != null && f.row !== i && (f.id === o.id || [lay.b, lay.z, lay.h].includes(o.id)) ? (f.slice ? 0.16 : 0.35) : 1);
      if (o.rows) for (let i = 0; i < g.n; i++) S.math(x0 - 18, g.cell(i, 0)[1], o.rows.replace('#', i + 1), { size: 38, c: o.rowsC || 'mute', anchor: 'end', a: la * rowLit(i) });
      if (o.cols) for (let j = 0; j < g.m; j++) S.math(g.cell(0, j)[0], y0 - 30, o.cols.replace('#', j + 1), { size: 38, c: o.colsC || 'mute', a: la });
      // role words stay horizontal: the row role heads the row-label column, the column role sits over the columns
      if (o.rowRole) S.label(x0 - 14, y0 - 30, o.rowRole, { size: 34, c: 'mute', anchor: 'end', a: la });
      if (o.colRole) S.label(0, y0 - (o.cols || o.rowRole ? 84 : 30), o.colRole, { size: 34, c: 'mute', a: la });
      const rw = roleW(o.role || '', 34);
      const sx = -(rw + 52) / 2;
      S.math(sx + 18, y1 + 46, tex(o.c, o.sym), { size: 52, a: la });
      if (o.role) S.label(sx + 52, y1 + 46, o.role, { size: 34, c: 'mute', anchor: 'start', a: la });
      S.tag(0, y1 + 108, shapeTex(v), { math: true, size: 36, c: o.c === 'ink' ? 'c1' : o.c, a: la, rot: -1.5 });
    },

    pixels(S, o, ctx, dr) {
      const v = L.flat(ctx.V[o.of]), n = v.length, sz = 150, gap = 26, w = n * sz + (n - 1) * gap;
      const la = cl01(dr * 2 - 1);
      for (let j = 0; j < n; j++) {
        const x = -w / 2 + j * (sz + gap);
        S.rect(x, -sz / 2, sz, sz, { c: 'ink', w: 'mark', fill: tone(v[j]), fc: 'ink', draw: dr });
        S.math(x + sz / 2, -sz / 2 - 40, tex('c1', `x_{${j + 1}}`), { size: 40, a: la });
        S.label(x + sz / 2, sz / 2 + 44, fmt(v[j]), { font: 'num', size: 44, c: 'c1', a: la });
      }
      if (o.role) S.label(-40, sz / 2 + 118, o.role, { size: 34, c: 'mute', a: la });
      S.tag(roleW(o.role || '', 34) / 2 + 30, sz / 2 + 118, `1{\\times}${n}`, { math: true, size: 36, c: 'c1', a: la, rot: -1.5 });
    },

    // Architecture overview: big blocks with real contents; each arrow carries the tensor that flows on it.
    arch(S, o, ctx, dr) {
      const n = o.blocks.length, span = n * ARCH.bw + (n - 1) * ARCH.gap;
      const bx = (k) => -span / 2 + ARCH.bw / 2 + k * (ARCH.bw + ARCH.gap);
      o.blocks.forEach((b, k) => {
        const cx = bx(k), d = cl01(dr * 1.3 - k * 0.1);
        S.rect(cx - ARCH.bw / 2, -ARCH.bh / 2, ARCH.bw, ARCH.bh, { c: 'ink', w: 'mark', fill: 'shade', fc: b.c || 'c1', r: 20, draw: d });
        ICON[b.icon](S, cx, 0, ctx, b, d);
        S.label(cx, ARCH.bh / 2 + 52, b.label, { size: 44, a: d });
        if (k < n - 1) {
          const ax0 = cx + ARCH.bw / 2 + 14, ax1 = cx + ARCH.bw / 2 + ARCH.gap - 14;
          S.arrow(ax0, 0, ax1, 0, { c: 'ink', w: 'mark', draw: d });
          if (b.out) {
            const oo = ctx.objs[b.out];
            S.tag((ax0 + ax1) / 2, -48, shapeTex(ctx.V[oo ? oo.of : b.out]), { math: true, size: 34, c: oo && oo.c !== 'ink' ? oo.c : 'c1', a: d, rot: -1.5 });
          }
        }
      });
      if (dr >= 1) {
        const ph = ((ctx.t * 0.3) % 1) * (n - 1);
        const k = Math.floor(ph), f = ph - k;
        const gx0 = bx(k) + ARCH.bw / 2 + 14, gx1 = bx(k + 1) - ARCH.bw / 2 - 14;
        const span01 = ARCH.gap / (ARCH.bw + ARCH.gap);
        const q = (f - (1 - span01) / 2) / span01;
        if (q > 0 && q < 1) S.dot(lerp(gx0, gx1, q), 0, 12, { c: 'c3', fill: 'solid' });
      }
    },

    neuron(S, o, ctx, dr) {
      const W = ctx.V[o.w], nI = W[0].length, nO = W.length;
      const iy = (j) => (j - (nI - 1) / 2) * 130, oy = (i) => (i - (nO - 1) / 2) * 190;
      const X_IN = -190, X_N = 110, X_A = 230;
      const mx = Math.max(...L.flat(W).map(Math.abs));
      const f = ctx.focus;
      for (let i = 0; i < nO; i++) for (let j = 0; j < nI; j++) {
        let lit = 1;
        if (f && !f.all && f.id === o.w) lit = (f.row == null || f.row === i) && (f.col == null || f.col === j) ? 1 : lerp(1, 0.18, f.k);
        const w = W[i][j];
        S.line(X_IN + 34, iy(j), X_N - 46, oy(i), { c: 'c4', w: 2 + (7 * Math.abs(w)) / mx, dash: w < 0, a: lit, draw: dr });
      }
      for (let j = 0; j < nI; j++) {
        const lit = f && !f.all && f.id === o.w && f.col != null && f.col !== j ? lerp(1, 0.3, f.k) : 1;
        S.circle(X_IN, iy(j), 34, { c: 'ink', w: 'mark', fill: 'shade', fc: 'c1', draw: dr, a: lit });
        S.math(X_IN, iy(j), tex('c1', `x_{${j + 1}}`), { size: 36, a: cl01(dr * 2 - 1) * lit });
      }
      for (let i = 0; i < nO; i++) {
        const lit = f && !f.all && f.id === o.w && f.row != null && f.row !== i ? lerp(1, 0.3, f.k) : 1;
        S.circle(X_N, oy(i), 46, { c: 'ink', w: 'mark', fill: 'shade', fc: 'c4', draw: dr, a: lit });
        S.math(X_N, oy(i), '\\Sigma', { size: 40, a: cl01(dr * 2 - 1) * lit });
        S.line(X_N + 46, oy(i), X_A - 32, oy(i), { c: 'ink', w: 'guide', draw: dr, a: lit });
        S.rect(X_A - 32, oy(i) - 32, 64, 64, { c: 'ink', w: 'mark', r: 10, draw: dr, a: lit });
        S.line(X_A - 22, oy(i) + 14, X_A, oy(i) + 14, { c: 'c3', w: 'mark', draw: dr, a: lit });
        S.line(X_A, oy(i) + 14, X_A + 20, oy(i) - 16, { c: 'c3', w: 'mark', draw: dr, a: lit });
        S.math(X_A + 60, oy(i), `n_{${i + 1}}`, { size: 38, c: 'mute', anchor: 'start', a: cl01(dr * 2 - 1) * lit });
      }
    },

    plot(S, o, ctx, dr) {
      const g = plotGeo(o);
      axesCross(S, g, o, dr);
      const fn = L.act[o.fn];
      if (o.fn === 'relu') {
        S.line(g.px(g.xr[0]), g.py(0), g.px(0), g.py(0), { c: 'c3', w: 'hero', draw: dr });
        S.line(g.px(0), g.py(0), g.px(Math.min(g.xr[1], g.yr[1])), g.py(Math.min(g.xr[1], g.yr[1])), { c: 'c3', w: 'hero', draw: dr });
      } else {
        const pts = [];
        for (let k = 0; k <= 48; k++) { const xv = lerp(g.xr[0], g.xr[1], k / 48); pts.push([g.px(xv), g.py(fn(xv))]); }
        S.path(pts, { c: 'c3', w: 'hero', draw: dr });
      }
      if (o.tex) S.math(g.px(0) - 18, g.py(g.yr[1]) - 64, o.tex, { size: 44, anchor: 'start', a: cl01(dr * 2 - 1) });
      // neurons activated in earlier beats keep a small point on the curve
      const zz = ctx.V[ctx.lay.z || 'z'];
      for (const b of ctx.les.beats) {
        if (b.k >= ctx.beat.k) break;
        for (const st of b.steps) {
          if (st.verb !== 'activate' || typeof st.row !== 'number' || (st.opt.plot || 'relu') !== o.id) continue;
          const zv = zz[st.row][0], xv = Math.max(g.xr[0], Math.min(g.xr[1], zv));
          S.dot(g.px(xv), g.py(fn(zv)), 10, { c: 'c3', fill: 'solid', a: 0.6 });
          S.math(g.px(xv), g.py(fn(zv)) - 40, `n_{${st.row + 1}}`, { size: 34, c: 'mute' });
        }
      }
    },

    plane(S, o, ctx, dr) { axesCross(S, plotGeo(o), o, dr); },

    eq(S, o, ctx, dr) { S.math(0, 0, fillTex(o.tex, ctx), { size: o.size || 72, a: cl01(dr * 1.5) }); },
  };

  // Template: {W} -> coloured symbol, {W.shape} -> coloured 2x3, {z.1} -> coloured value of row 1.
  function fillTex(s, ctx) {
    return s.replace(/\{(\w+)(?:\.(\w+))?\}/g, (m, id, part) => {
      const o = ctx.objs[id];
      if (!o) return m;
      const v = ctx.V[o.of];
      const body = part == null ? o.sym : part === 'shape' ? shapeTex(v) : fmt(v[+part - 1][0]);
      return tex(o.c, body);
    });
  }

  function plotGeo(o) {
    const w = o.w || 440, h = o.h || 330, xr = o.xr || [-1.2, 1.2], yr = o.yr || [-1.2, 1.2];
    return { w, h, xr, yr, px: (x) => -w / 2 + ((x - xr[0]) / (xr[1] - xr[0])) * w, py: (y) => h / 2 - ((y - yr[0]) / (yr[1] - yr[0])) * h };
  }
  // Stage-space mapping of a plot/plane object (its pose scale included).
  function plotMap(ctx, id) {
    const o = ctx.objs[id], pz = ctx.pose[id];
    if (!pz) return null;
    const g = plotGeo(o);
    return { g, s: pz.s, X: (x) => pz.x + pz.s * g.px(Math.max(g.xr[0], Math.min(g.xr[1], x))), Y: (y) => pz.y + pz.s * g.py(Math.max(g.yr[0], Math.min(g.yr[1], y))) };
  }
  function axesCross(S, g, o, dr) {
    const ax = { c: 'ink', w: 'mark', draw: dr };
    S.arrow(g.px(g.xr[0]) - 10, g.py(0), g.px(g.xr[1]) + 26, g.py(0), ax);
    S.arrow(g.px(0), g.py(g.yr[0]) + 10, g.px(0), g.py(g.yr[1]) - 26, ax);
    const la = cl01(dr * 2 - 1);
    for (const xv of o.xt != null ? o.xt : [-1, 1]) {
      S.line(g.px(xv), g.py(0) - 9, g.px(xv), g.py(0) + 9, { c: 'ink', w: 'guide', draw: dr });
      S.label(g.px(xv), g.py(0) + 40, xv < 0 ? '−' + Math.abs(xv) : String(xv), { size: 34, c: 'mute', a: la });
    }
    for (const yv of o.yt || [1]) {
      S.line(g.px(0) - 9, g.py(yv), g.px(0) + 9, g.py(yv), { c: 'ink', w: 'guide', draw: dr });
      S.label(g.px(0) - 22, g.py(yv), yv < 0 ? '−' + Math.abs(yv) : String(yv), { size: 34, c: 'mute', anchor: 'end', a: la });
    }
    if (o.xl) S.math(g.px(g.xr[1]) + 56, g.py(0), o.xl, { size: 44, a: la, anchor: 'start' });
    if (o.yl && !o.tex) S.math(g.px(0) + 34, g.py(g.yr[1]) - 6, o.yl, { size: 44, a: la, anchor: 'start' });
  }

  // Contents of the architecture blocks (block is 280 x 260, centred at cx, cy).
  const ICON = {
    pixels(S, cx, cy, ctx, b, d) {
      const v = L.flat(ctx.V[b.of || 'x']);
      v.forEach((val, j) => {
        const x = cx + (j - (v.length - 1) / 2) * 80;
        S.rect(x - 32, cy - 64, 64, 64, { c: 'ink', w: 'guide', fill: tone(val), fc: 'ink', draw: d });
        S.label(x, cy + 34, fmt(val).replace(/^0/, ''), { font: 'num', size: 36, c: 'c1', a: d });
      });
    },
    dense(S, cx, cy, ctx, b, d) {
      const W = ctx.V[b.w || ctx.lay.W || 'W'], nI = W[0].length, nO = W.length;
      const mx = Math.max(...L.flat(W).map(Math.abs));
      const iy = (j) => cy + (j - (nI - 1) / 2) * 62, oy = (i) => cy + (i - (nO - 1) / 2) * 92;
      for (let i = 0; i < nO; i++) for (let j = 0; j < nI; j++) S.line(cx - 80, iy(j), cx + 50, oy(i), { c: 'c4', w: 2 + (5 * Math.abs(W[i][j])) / mx, dash: W[i][j] < 0, draw: d });
      for (let j = 0; j < nI; j++) S.circle(cx - 80, iy(j), 15, { c: 'ink', w: 'guide', fill: 'solid', fc: 'c1', draw: d });
      for (let i = 0; i < nO; i++) { S.circle(cx + 62, oy(i), 32, { c: 'ink', w: 'mark', fill: 'shade', fc: 'c4', draw: d }); S.math(cx + 62, oy(i), '\\Sigma', { size: 34, a: d }); }
    },
    hinge(S, cx, cy, ctx, b, d) {
      S.arrow(cx - 100, cy + 50, cx + 100, cy + 50, { c: 'ink', w: 'guide', draw: d });
      S.arrow(cx, cy + 90, cx, cy - 95, { c: 'ink', w: 'guide', draw: d });
      S.line(cx - 92, cy + 50, cx, cy + 50, { c: 'c3', w: 'hero', draw: d });
      S.line(cx, cy + 50, cx + 85, cy - 35, { c: 'c3', w: 'hero', draw: d });
    },
    cells(S, cx, cy, ctx, b, d) {
      const v = L.flat(ctx.V[b.of || 'h']);
      v.forEach((val, i) => {
        const y = cy + (i - (v.length - 1) / 2) * 70;
        S.rect(cx - 62, y - 30, 124, 60, { c: 'ink', w: 'guide', r: 6, draw: d });
        S.label(cx, y, fmt(val), { font: 'num', size: 40, c: 'c3', a: d });
      });
    },
  };

  // ---------- verb overlays ----------
  // Worked line of a calc beat: pairs on line A, products on B, column sum, bias, hero z.
  function unrollGeo(st, ctx) {
    const wk = ctx.beat.work || { x0: STAGE.x0, x1: 1220, y0: 620, y1: STAGE.y1 };
    // the sum column sits under the last pair, so the line needs (n - 1) steps + the hero number
    const n = st.n, avail = wk.x1 - wk.x0;
    const step = Math.min(360, (avail - 430) / Math.max(1, n - 1));
    const X = (j) => wk.x0 + 150 + j * step;
    const xs = X(n - 1) + 110;
    const A = (st.opt.at && st.opt.at[1]) || wk.y0 + 30;
    return { X, xs, A, B: A + 78, C: A + 150, R: A + 186, Z: A + 244, half: Math.min(76, step * 0.22) };
  }
  const OVER = {
    dotUnroll(S, st, p, ctx) {
      const { lay, V } = ctx;
      const i = st.row, G = unrollGeo(st, ctx);
      const terms = V._dots[i].terms;
      const tTot = st.n * TERM + COLLAPSE, pt = p * tTot;
      for (let j = 0; j < st.n; j++) {
        const q = (pt - j * TERM) / TERM;
        if (q <= 0) continue;
        const X = G.X(j);
        const wB = [X - G.half, G.A], xB = [X + G.half, G.A];
        const wv = V[lay.W][i][j], xv = V[lay.x][j][0];
        fly(S, cellPos(ctx, lay.W, i, j), wB, seg(q, 0, 0.32), fmt(wv), 'c4', 48);
        fly(S, cellPos(ctx, lay.x, j, 0), xB, seg(q, 0.18, 0.5), fmt(xv), 'c1', 48);
        if (q >= 0.32) S.label(wB[0], wB[1], fmt(wv), { font: 'num', size: 48, c: 'c4' });
        if (q >= 0.5) S.label(xB[0], xB[1], fmt(xv), { font: 'num', size: 48, c: 'c1' });
        if (q >= 0.36) S.math(X, G.A, '\\cdot', { size: 48, a: seg(q, 0.36, 0.5) });
        if (j > 0 && q >= 0.3) S.math((X + G.X(j - 1)) / 2, G.A, '+', { size: 48, a: seg(q, 0.3, 0.45) });
        const c = seg(pt, st.n * TERM, st.n * TERM + COLLAPSE * 0.7);
        const pa = seg(q, 0.55, 0.75) * (1 - seg(c, 0.75, 1));
        if (pa > 0.01) {
          S.label(lerp(X, G.xs, ease(c)), G.B, fmt(terms[j]), { font: 'num', size: 48, c: 'ink', a: pa });
          if (q >= 0.6 && c < 0.05) S.line(X - 60, G.A + 42, X + 60, G.A + 42, { c: 'mute', w: 'guide', draw: seg(q, 0.55, 0.7) });
        }
      }
      const c2 = seg(pt, st.n * TERM + COLLAPSE * 0.55, tTot);
      if (c2 > 0) {
        S.math(G.xs - 100, G.B, '\\Sigma\\,=', { size: 48, a: c2 });
        S.label(G.xs + 20, G.B, fmt(V._dots[i].sum), { font: 'num', size: 56, c: 'ink', a: c2 });
      }
    },

    addBias(S, st, p, ctx) {
      const { lay, V } = ctx;
      const i = st.row, G = unrollGeo({ ...st, n: V[lay.x].length }, ctx);
      const bv = V[lay.b][i][0], zv = V[lay.z || 'z'][i][0];
      const bB = [G.xs + 20, G.C];
      fly(S, cellPos(ctx, lay.b, i, 0), bB, seg(p, 0, 0.3), fmt(bv), 'c2', 48);
      if (p >= 0.3) {
        S.math(G.xs - 100, G.C, '+', { size: 48 });
        S.label(bB[0], bB[1], fmt(bv), { font: 'num', size: 48, c: 'c2' });
      }
      if (p >= 0.38) S.line(G.xs - 130, G.R, G.xs + 110, G.R, { c: 'ink', w: 'mark', draw: seg(p, 0.38, 0.5) });
      const za = seg(p, 0.48, 0.62);
      if (za > 0) {
        const zc = ctx.objs[lay.z || 'z'].c;
        S.math(G.xs - 90, G.Z, tex(zc, `z_{${i + 1}}`) + '=', { size: 56, a: za, anchor: 'end' });
        S.num(G.xs + 30, G.Z, zv, { dec: 2, size: 100, c: zc === 'ink' ? 'c3' : zc, a: za });
      }
      fly(S, [G.xs + 30, G.Z], cellPos(ctx, lay.z || 'z', i, 0), seg(p, 0.72, 0.92), fmt(zv), 'ink', 48, 80);
    },

    activate(S, st, p, ctx) {
      const { lay, V } = ctx;
      if (st.row === 'plane') return foldPlane(S, st, p, ctx);
      const m = plotMap(ctx, st.opt.plot || 'relu');
      if (!m) return;
      const i = st.row, zv = V[lay.z || 'z'][i][0], hv = V[lay.h || 'h'][i][0];
      const { X, Y } = m;
      // z comes from its cell, or from the worked line's hero number when no z tensor is on stage
      let src = cellPos(ctx, lay.z || 'z', i, 0);
      if (!src && ctx.beat.work) { const G = unrollGeo({ n: V[lay.x].length, opt: {} }, ctx); src = [G.xs + 30, G.Z]; }
      fly(S, src, [X(zv), Y(0) + 46], seg(p, 0, 0.22), fmt(zv), 'ink', 44, 90);
      if (p >= 0.22) {
        S.label(X(zv), Y(0) + 46, fmt(zv), { font: 'num', size: 40, c: 'ink' });
        const r = ease(seg(p, 0.25, 0.48));
        const yy = lerp(0, hv, r);
        if (zv > 0) S.line(X(zv), Y(0), X(zv), Y(yy), { c: 'mute', w: 'guide', dash: true });
        else S.line(X(m.g.xr[0]), Y(0), X(0), Y(0), { c: 'c2', w: 14, a: 0.55 * seg(p, 0.25, 0.4) });
        const r2 = ease(seg(p, 0.5, 0.68));
        if (r2 > 0 && hv > 0) S.line(X(zv), Y(hv), lerp(X(zv), X(0), r2), Y(hv), { c: 'c3', w: 'guide', dash: true });
        S.dot(X(zv), Y(yy), 14, { c: 'c3', fill: 'solid' });
        if (r2 > 0) S.label(X(0) - 30, Y(hv) - (hv > 0 ? 0 : 44), fmt(hv), { font: 'num', size: 52, c: 'c3', anchor: 'end', a: r2 });
        fly(S, [X(0) - 70, Y(hv)], cellPos(ctx, lay.h || 'h', i, 0), seg(p, 0.76, 0.95), fmt(hv), 'c3', 44, 70);
      }
    },

    // Zoom out to a wider layer: N neurons fire in a wave, each drops its z into a tall z column.
    // Rows 1..2 are the lesson's neurons; extra rows use seeded toy weights, computed by lmath like the rest.
    fanOut(S, st, p, ctx) {
      const { lay, V, d } = ctx;
      const N = st.n, seed = ctx.les.spec.seed || 7;
      const Wb = V[lay.W].map((r) => r.slice()), bb = V[lay.b].map((r) => r.slice());
      const nI = Wb[0].length;
      for (let i = Wb.length; i < N; i++) {
        Wb.push(Array.from({ length: nI }, (_, j) => Math.round((Ink.hash01(`fanW${i}:${j}`, seed) * 2 - 1) * 10) / 10));
        bb.push([Math.round((Ink.hash01(`fanB${i}`, seed) * 0.6 - 0.3) * 10) / 10]);
      }
      const zb = L.add(L.matvec(Wb, d[lay.x]).y, bb);
      const show = seg(p, 0, 0.06) * (1 - seg(p, 0.86, 0.97));
      if (show <= 0.01) return;
      const ch = Math.min(66, 640 / N), y0 = 590 - (N * ch) / 2;
      const XI = 470, XN = 950, XZ = 1340;
      const xs = L.flat(d[lay.x]);
      const tW = (k) => seg(p, 0.12 + (k / N) * 0.62, 0.12 + ((k + 1) / N) * 0.62);
      const mx = Math.max(...L.flat(Wb).map(Math.abs));
      S.g({ a: show }, () => {
        for (let k = 0; k < N; k++) {
          const yk = y0 + ch * (k + 0.5), f = tW(k), firing = f > 0 && f < 1;
          for (let j = 0; j < nI; j++) S.line(XI + 36, 590 + (j - 1) * 170, XN - 24, yk, { c: 'c4', w: firing ? 2 + (5 * Math.abs(Wb[k][j])) / mx : 1.6, dash: Wb[k][j] < 0, a: firing ? 0.95 : 0.22, draw: seg(p, 0, 0.12) });
          S.circle(XN, yk, Math.min(24, ch * 0.36), { c: 'ink', w: 'guide', fill: f > 0.3 ? 'solid' : 'shade', fc: k < V[lay.W].length ? 'c4' : 'mute', draw: seg(p, 0, 0.12) });
          fly(S, [XN + 30, yk], [XZ, yk], seg(f, 0.25, 1), fmt(zb[k][0]), 'ink', 38, 20);
          if (f >= 1) S.label(XZ, yk, fmt(zb[k][0]), { font: 'num', size: 38, c: 'ink' });
        }
        xs.forEach((v, j) => { S.circle(XI, 590 + (j - 1) * 170, 36, { c: 'ink', w: 'mark', fill: 'shade', fc: 'c1' }); S.math(XI, 590 + (j - 1) * 170, tex('c1', `x_{${j + 1}}`), { size: 38 }); S.label(XI - 60, 590 + (j - 1) * 170, fmt(v), { font: 'num', size: 40, c: 'c1', anchor: 'end' }); });
        const zy0 = y0 - 4, zy1 = y0 + N * ch + 4, zx0 = XZ - 66, zx1 = XZ + 66;
        const br = { c: 'ink', w: 'mark' };
        S.line(zx0 + 14, zy0, zx0, zy0, br); S.line(zx0, zy0, zx0, zy1, br); S.line(zx0, zy1, zx0 + 14, zy1, br);
        S.line(zx1 - 14, zy0, zx1, zy0, br); S.line(zx1, zy0, zx1, zy1, br); S.line(zx1, zy1, zx1 - 14, zy1, br);
        S.math(XZ + 110, 560, 'z', { size: 56, anchor: 'start' });
        S.tag(XZ + 150, 640, `${N}{\\times}1`, { math: true, size: 36, c: 'c1', rot: -1.5 });
        S.math(XN, y0 - 44, `${N}\\ \\text{neurons}`, { size: 40, c: 'mute' });
      });
    },

    morph(S, st, p, ctx) {
      const from = ctx.objs[st.from], to = ctx.objs[st.to];
      if (from.kind === 'pixels' && to.kind === 'tensor') {
        const v = L.flat(ctx.V[from.of]), pz = ctx.pose[st.from];
        const n = v.length, sz = 150, gap = 26, w = n * sz + (n - 1) * gap;
        for (let j = 0; j < n; j++) {
          const a = [pz.x + pz.s * (-w / 2 + j * (sz + gap) + sz / 2), pz.y + pz.s * (sz / 2 + 44)];
          fly(S, a, cellPos(ctx, st.to, j, 0), seg(p, 0.42 + j * 0.16, 0.56 + j * 0.16), fmt(v[j]), 'c1', 48, 70);
        }
      }
      if (from.kind === 'tensor' && to.kind === 'plane') {
        const v = L.flat(ctx.V[from.of]), m = plotMap(ctx, st.to);
        if (!m) return;
        const { X, Y } = m;
        fly(S, cellPos(ctx, st.from, 0, 0), [X(v[0]), Y(0) + 44], seg(p, 0.3, 0.5), fmt(v[0]), 'ink');
        fly(S, cellPos(ctx, st.from, 1, 0), [X(0) - 60, Y(v[1])], seg(p, 0.45, 0.65), fmt(v[1]), 'ink');
        if (ctx.folding) return;
        if (p >= 0.5) S.label(X(v[0]), Y(0) + (v[1] < 0 ? -40 : 44), fmt(v[0]), { font: 'num', size: 40 });
        if (p >= 0.65) S.label(X(0) + (v[0] < 0 ? 24 : -24), Y(v[1]), fmt(v[1]), { font: 'num', size: 40, anchor: v[0] < 0 ? 'start' : 'end' });
        const r = ease(seg(p, 0.68, 0.95));
        if (r > 0) {
          S.line(X(v[0]), Y(0), X(v[0]), Y(v[1]), { c: 'mute', w: 'guide', dash: true, draw: r });
          S.line(X(0), Y(v[1]), X(v[0]), Y(v[1]), { c: 'mute', w: 'guide', dash: true, draw: r });
          S.arrow(X(0), Y(0), X(lerp(0, v[0], r)), Y(lerp(0, v[1], r)), { c: 'ink', w: 'hero' });
          S.math(X(v[0]) + 40, Y(v[1]) + 10, 'z', { size: 48, anchor: 'start', a: r });
        }
      }
    },

    knob(S, st, p, ctx) {
      const k = ctx.les.knob(st.knob);
      const o = ctx.objs[k.path[0]];
      const at = st.opt.at || (ctx.beat.at._knobAt ? [ctx.beat.at._knobAt.x, ctx.beat.at._knobAt.y] : [960, 900]);
      const val = ctx.V[k.path[0]][k.path[1]][k.path[2]];
      const x0 = at[0] - 140, x1 = at[0] + 140, f = (val - k.min) / (k.max - k.min);
      S.line(x0, at[1], x1, at[1], { c: 'c4', w: 'mark' });
      S.line(x0, at[1], lerp(x0, x1, f), at[1], { c: 'c4', w: 'hero' });
      S.circle(lerp(x0, x1, f), at[1], 20, { c: 'ink', w: 'mark', fill: 'solid', fc: 'c4' });
      S.math(x0 - 26, at[1], tex(o.c, k.tex || k.id), { size: 44, anchor: 'end' });
    },
  };

  // Plane after a layer: the z point folds onto the allowed quadrant (h = ReLU(z)).
  function foldPlane(S, st, p, ctx) {
    const { lay, V } = ctx;
    const m = plotMap(ctx, 'plane');
    if (!m) return;
    const { g, X, Y } = m;
    const z = L.flat(V[lay.z || 'z']), h = L.flat(V[lay.h || 'h']);
    const ha = seg(p, 0, 0.25);
    if (ha > 0) {
      const hs = { c: 'c2', w: 0, fill: 'hatch', fc: 'c2', a: 0.45 * ha, off: false };
      S.rect(X(g.xr[0]), Y(0), X(g.xr[1]) - X(g.xr[0]), Y(g.yr[0]) - Y(0), hs);
      S.rect(X(g.xr[0]), Y(g.yr[1]), X(0) - X(g.xr[0]), Y(0) - Y(g.yr[1]), hs);
      // name the hatched region once: ReLU sends these coordinates to 0
      S.label((X(g.xr[0]) + X(0)) / 2, (Y(0) + Y(g.yr[0])) / 2, 'zeroed', { size: 40, c: 'c2', a: ha });
    }
    S.arrow(X(0), Y(0), X(z[0]), Y(z[1]), { c: 'ink', w: 'mark', a: lerp(1, 0.35, seg(p, 0.3, 0.5)) });
    // z label sits beyond the arrow tip, away from the axes
    const len = Math.hypot(z[0], z[1]) || 1;
    const zl = [X(z[0]) + (z[0] / len) * 46, Y(z[1]) - (z[1] / len) * 46];
    S.math(zl[0], zl[1], 'z', { size: 44, c: p < 0.5 ? 'ink' : 'mute' });
    const r = ease(seg(p, 0.3, 0.7));
    const px = lerp(z[0], h[0], r), py = lerp(z[1], h[1], r);
    if (r > 0) {
      S.line(X(z[0]), Y(z[1]), X(px), Y(py), { c: 'c3', w: 'guide', dash: true });
      S.arrow(X(0), Y(0), X(px), Y(py), { c: 'c3', w: 'hero' });
      S.dot(X(px), Y(py), 13, { c: 'c3', fill: 'solid' });
    }
    const la = seg(p, 0.7, 0.85);
    if (la > 0) {
      // h never has negative parts, so its label always fits in the open quadrant, above the point
      const lx = X(0) + 22, ly = Math.max(Y(g.yr[1]) + 30, Y(h[1]) - 58);
      S.math(lx, ly, tex('c3', 'h') + '\\,=', { size: 44, anchor: 'start', a: la });
      S.label(lx + 92, ly, `(${fmt(h[0])}, ${fmt(h[1])})`, { font: 'num', size: 40, c: 'c3', anchor: 'start', a: la });
    }
  }

  // =====================================================================================================
  // FILM (v8). A lesson whose beats carry `shot` is a motion film, not a board: one focus at a time, big,
  // a camera that travels. Cells are pale felt tiles (object-colour outline, flat shade), ink numbers; the ACTIVE
  // cell gets a stronger tint. Focus = the rest fades to ~30 % and a soft glow in the object's colour sits behind
  // it. Labels: TOP = the role name alone; UNDER = the shape in muted math (one baseline per row of objects);
  // LEFT = the symbol; RIGHT = index notation only (p₁, n₁ ..).
  //   shot: 'wide' | ['wide', {fan: n}] | ['dive', 'arch.block'] | ['hero', id] | ['dock', id, 'left'|'right', heroId]
  //         | ['meet', a, b] | ['close', W, row] | ['pull', row]
  // =====================================================================================================
  const F = { title: 2.0, move: 1.3, dive: 2.6, diveNet: 3.6, rise: 2.4, creep: 0.02, end: 1.3 };
  const FDUR = { dotUnroll: (n, fast) => (fast ? n * 0.6 + 1.0 : 1.3 + n * 1.25 + 2.15), addBias: (fast) => (fast ? 2.2 : 4.2),
    activate: 3.6, activatePlane: 3.4, morph: 3.6, morphPlane: 2.4, shapeCheck: 4.4, fanOut: 7.5, think: 4, wait: 1, pass: 2.8 };
  // column picture (meet): each column w_j is copied down, x_j flies in and scales it, the columns add up to W x
  const CM = { per: 2.6, sum: 2.8, y: 820, tw: 150, th: 92, num: 50, sp: 330 };
  const TILE = { col: 240, mat: 210, h: 132 };
  const NUMS = { col: 88, mat: 82, k: 0.8 };   // cell number sizes (local); pull at s 0.7 keeps them >= 57 px
  const FLAND = 0.92;   // addBias: the result lands in its z tile at this fraction of the step
  const IMG = { cell: 62, arch: 25 };   // picture cell: hero shot / architecture block
  // label sizes per pose mode (local units): sym = symbol on the left, name/chip = top line, side = row notation
  // a picture: kind 'image', or kind 'pixels' with a size n (the lint knows only 'pixels')
  const isPic = (o) => !!o && (o.kind === 'image' || (o.kind === 'pixels' && o.n > 0));
  const LAB = {
    hero: { sym: 160, name: 54, chip: 60, side: 1, col: 1 },
    meet: { sym: 140, name: 56, chip: 66, col: 1 },
    dock: { sym: 130, name: 66, chip: 76 },
    compact: { sym: 120, name: 64, chip: 68 },
    close: { sym: 120 },
    zoom: { symTop: 120 },
  };

  function compileFilm(spec) {
    const les = { id: spec.id, spec, film: true, data: JSON.parse(JSON.stringify(spec.data)), manual: {}, knobs: spec.knobs || [], warnings: [] };
    const lay = spec.layer || {};
    const objs = spec.objects;
    for (const id in objs) objs[id].id = id;
    const archObj = Object.values(objs).find((o) => o && o.kind === 'arch');
    const crumbRoot = spec.crumbRoot !== undefined
      ? spec.crumbRoot
      : (archObj && archObj.root !== undefined ? archObj.root : 'net');
    les.crumbRoot = crumbRoot;
    les.ops = spec.ops || [];
    les.opFor = (key) => les.ops.find((o) => o.out === key);
    // a part lifted out of a bigger object (op pick) starts empty, not with '?'
    // a picked part that a calc lifts out starts empty (no '?'): its values arrive by flying out of the whole
    const calced = new Set();
    for (const b of spec.beats || []) for (const d of b.do || []) if (Array.isArray(d) && d[0] === 'calc') calced.add(d[1]);
    for (const id in objs) {
      const op = les.opFor(objs[id].of);
      if (op && op.fn === 'pick' && calced.has(id) && objs[id].blank == null) { objs[id].blank = true; objs[id].quiet = true; }
    }
    les.values = function (d) {
      const v = { ...d };
      if (lay.W && lay.x && v[lay.W] && v[lay.x]) {
        const m = L.matvec(v[lay.W], v[lay.x]);
        v._dots = m.rows;
        v[lay.z || 'z'] = lay.b ? L.add(m.y, v[lay.b]) : m.y;
        v[lay.h || 'h'] = L.map(v[lay.z || 'z'], L.act[lay.act || 'relu']);
      }
      L.runOps(v, les.ops);
      return v;
    };
    const parseBind = (b) => { const m = /^(\w+)\[(\d+)\](?:\[(\d+)\])?$/.exec(b); return [m[1], +m[2], m[3] ? +m[3] : 0]; };
    les.knobs.forEach((k) => { k.path = parseBind(k.bind); k.base = les.data[k.path[0]][k.path[1]][k.path[2]]; });
    les.knob = (id) => les.knobs.find((k) => k.id === id);
    les.setKnob = (id, val) => { les.manual[id] = val; };
    les.resetKnobs = () => { les.manual = {}; };
    const V0 = les.values(les.data);
    const nIn = V0[lay.x] ? V0[lay.x].length : 3;

    const audioTimings = spec.audioTimings || (typeof window !== 'undefined' && window.__inkAudioTimings && window.__inkAudioTimings[spec.id]) || null;
    let t = 0, prevB = null;
    les.fills = [];
    les.beats = spec.beats.map((b, k) => {
      if (words(b.say) > 14) throw new Error(`lesson ${spec.id} beat ${k + 1}: say has ${words(b.say)} words (max 14)`);
      if (b.title && words(b.title) > 4) les.warnings.push(`beat ${k + 1}: title has ${words(b.title)} words (max 4)`);
      const sh = normShot(b.shot);
      const beat = { k, name: b.name || 'shot ' + (k + 1), q: b.q || '', say: b.say || '', title: b.title || '', t0: t, shot: sh, steps: [], spec: b };
      const env = { objs, V: V0, les, sh, lay };
      let s = t + (b.title ? F.title : 0.15);
      beat.mv0 = s;
      beat.mv1 = s + (sh.kind === 'dive' ? (archBlock(objs, sh).icon === 'net' ? F.diveNet : F.dive) : sh.kind === 'rise' ? F.rise : F.move);
      s = beat.mv1 + 0.35;
      const raw = [];
      if (sh.kind === 'close') raw.push(['dotUnroll', sh.row], ['addBias', sh.row]);
      if (sh.kind === 'pull') raw.push(['dotUnroll', sh.row, { fast: true }], ['addBias', sh.row, { fast: true }]);
      if (sh.kind === 'meet') {
        // the column picture needs (n x k) times (k x 1); any matching pair still gets the shape check
        const A = V0[objs[sh.a].of], B = V0[objs[sh.b].of], fits = A && B && A[0].length === B.length;
        if (fits && B[0].length === 1) raw.push(['colMix', sh.a, sh.b]);
        if (fits) raw.push(['shapeCheck', sh.a, sh.b]);
      }
      if (sh.kind === 'wide' && sh.fan) raw.push(['fanOut', { n: sh.fan }]);
      if (sh.kind === 'rise') raw.push(['pass']);
      raw.push(...(b.do || []));
      if (b.think) {
        const i = raw.findIndex((r) => r[0] === b.think.reveal);
        raw.splice(i < 0 ? raw.length : i, 0, ['think', b.think.q]);
      }
      for (const r of raw) {
        const st = filmStep(r, nIn, env);
        st.beat = k; st.t0 = s; st.t1 = s + st.dur;
        beat.steps.push(st);
        s = st.t1 + st.hold;
        // when values land in blank tensors (z, h): drives the cells and the landing flash
        if (st.verb === 'addBias') les.fills.push({ id: lay.z || 'z', i: st.row, t: st.t0 + st.dur * FLAND });
        if (st.verb === 'activate' && typeof st.row === 'number') les.fills.push({ id: lay.h || 'h', i: st.row, t: st.t1 - 0.15 });
        if (st.verb === 'activate' && st.row === 'plane') for (let i = 0; i < (V0[lay.h || 'h'] || []).length; i++) les.fills.push({ id: lay.h || 'h', i, t: st.t0 + st.dur * 0.85 });
        if (st.verb === 'calc') for (const c of st.lands) les.fills.push({ id: st.out, i: c[0], j: c[1], t: st.t0 + c[2] });
      }
      // a closing question (beat `q`) is asked once the beat's work is done, then held for the viewer
      beat.qAt = s;
      beat.t1 = s + (raw.length ? F.end : (b.hold || 3.2)) + (b.q ? FQ.hold : 0);
      t = beat.t1;
      const th = beat.steps.find((x) => x.verb === 'think');
      beat.pauses = th ? [th.t0 + 1.2] : [];
      beat.mid = (beat.mv0 + beat.mv1) / 2;
      Object.assign(beat, framing(sh, beat, objs, V0, lay, prevB, les.ops, crumbRoot));
      // once the last work line is done, the camera re-centres the shot in the free space (and pushes in a little)
      const lastLine = [...beat.steps].reverse().find((q) => q.verb === 'calc' && q.style !== 'curve' && q.style !== 'pick');
      if (lastLine && beat.level === 'inner') beat.settle = { t: lastLine.t1 + SETTLE.lead, cam: settleCam(beat, objs, V0) };
      // a closing question waits until the camera has settled (a bubble is placed against a still frame)
      if (beat.settle && b.q) { const late = beat.settle.t + SETTLE.dur - FQ.lead - beat.qAt; if (late > 0) { beat.qAt += late; beat.t1 += late; t = beat.t1; } }
      const atMin = audioTimings && audioTimings[k] && audioTimings[k].minDur;
      if (typeof atMin === 'number' && beat.t1 - beat.t0 < atMin) {
        beat.t1 = beat.t0 + atMin;
        t = beat.t1;
      }
      prevB = beat;
      // a shot with a camera pan ends in a different place: the next shot starts from there
      if (beat.pan) { beat.posesEnd = {}; for (const id in beat.poses) beat.posesEnd[id] = { ...beat.poses[id], a: beat.pan.a[id] != null ? beat.pan.a[id] : beat.poses[id].a }; }
      // a picture that stood up as a tensor is gone at the end of its shot
      for (const st of beat.steps) if (st.verb === 'morph' && isPic(objs[st.from]) && beat.poses[st.from]) {
        beat.posesEnd = beat.posesEnd || { ...beat.poses };
        beat.posesEnd[st.from] = { ...beat.poses[st.from], a: 0 };
      }
      return beat;
    });
    les.dur = t;
    les.beatAt = (tt) => { for (const b of les.beats) if (tt < b.t1) return b; return les.beats[les.beats.length - 1]; };
    les.scene = Ink.scene({
      id: 'lesson-' + spec.id, dur: les.dur, seed: spec.seed || 7, layout: 'solo', title: null,
      heroBox: { x: 330, y: 240, w: 1260, h: 680 },
      draw(S, tt) { drawFilm(S, tt, les); },
    });
    return les;
  }

  const archBlock = (objs, sh) => { const o = objs[sh.arch]; return (o && o.blocks && o.blocks.find((b) => b.id === sh.block)) || {}; };
  function normShot(s) {
    const a = Array.isArray(s) ? s : [s];
    const kind = a[0];
    switch (kind) {
      case 'wide': return { kind, fan: a[1] && a[1].fan };
      case 'dive': case 'rise': { const [arch, block] = a[1].split('.'); return { kind, arch, block }; }
      case 'hero': return { kind, id: a[1] };
      case 'dock': return { kind, id: a[3], dock: a[1], side: a[2] || 'left' };
      case 'meet': return { kind, a: a[1], b: a[2] };
      case 'close': return { kind, id: a[1], row: a[2] || 0 };
      case 'pull': return { kind, row: a[1] || 0 };
      case 'focus': return { kind, id: a[1], part: a[2] || null, opts: a[3] || {} };
      case 'stage': return { kind, items: a[1] || [], opts: a[2] || {} };
      default: throw new Error(`lesson: unknown shot "${kind}" (use wide, dive, rise, hero, dock, meet, close, pull, focus, stage)`);
    }
  }
  function filmStep(raw, nIn, env) {
    const [verb, ...rest] = raw;
    const opt = rest.length && typeof rest[rest.length - 1] === 'object' && !Array.isArray(rest[rest.length - 1]) ? rest.pop() : {};
    const st = { verb, args: rest, opt, row: rest[0], fast: !!opt.fast, hold: opt.hold != null ? opt.hold : opt.fast ? 0.35 : 1.0 };
    switch (verb) {
      case 'dotUnroll': st.n = nIn; st.dur = FDUR.dotUnroll(nIn, st.fast); break;
      case 'addBias': st.dur = FDUR.addBias(st.fast); break;
      case 'activate': st.dur = st.row === 'plane' ? FDUR.activatePlane : FDUR.activate; st.hold = 1.4; break;
      case 'morph': st.from = rest[0]; st.to = rest[1]; st.dur = FDUR[rest[1] === 'plane' ? 'morphPlane' : 'morph']; break;
      case 'colMix': st.A = rest[0] || env.lay.W; st.B = rest[1] || env.lay.x; st.n = env.V[env.objs[st.A].of][0].length; st.dur = st.n * CM.per + CM.sum; st.hold = 0.6; break;
      case 'shapeCheck': st.A = rest[0] || env.lay.W; st.B = rest[1] || env.lay.x; st.dur = FDUR.shapeCheck; st.hold = 1.2; break;
      case 'calc': calcPlan(st, rest[0], env); break;
      case 'fanOut': st.n = opt.n || 10; st.dur = FDUR.fanOut; st.hold = 2.2; break;
      case 'knob': st.knob = rest[0]; st.keys = rest[1]; st.dur = st.keys[st.keys.length - 1][0]; break;
      case 'think': st.q = rest[0]; st.dur = FDUR.think; st.hold = 0; break;
      case 'wait': st.dur = rest[0] || 1; break;
      case 'pass': st.dur = FDUR.pass; st.hold = 0.5; break;
      default: throw new Error(`lesson: verb "${verb}" is not available in a film lesson`);
    }
    return st;
  }

  // Where every object sits in a shot (inner layer, 1920 x 1080), plus level, breadcrumb and camera.
  function framing(sh, beat, objs, V, lay, prev, ops, crumbRoot = 'net') {
    const P = {}, z = lay.z || 'z', h = lay.h || 'h';
    const hasRoot = crumbRoot !== null && crumbRoot !== '';
    const prefix = hasRoot ? [String(crumbRoot)] : [];
    const crumbOf = (id) => { const o = objs[id] || {}; return o.block ? prefix.concat([o.block]) : prefix.slice(); };
    let level = 'inner', crumb = prefix.slice(), cam = { zoom: 1, cx: 960, cy: 540 };
    const hero = (id, x, y, s) => (P[id] = { x: x != null ? x : 960, y: y != null ? y : 540, s: s || 1, a: 1, f: 1, mode: 'hero' });
    const side = (id, sideName, a, s) => (P[id] = { x: sideName === 'left' ? 280 : 1700, y: 560, s: s || 0.62, a: a != null ? a : 0.3, f: 0, mode: 'dock' });
    // objects in one row share one top-label baseline: the tallest top (local units, same scale)
    const shareTop = (ids) => {
      const top = Math.max(...ids.map((id) => tensorTopOf(objs[id], V[objs[id].of], P[id].mode)));
      const bot = Math.max(...ids.map((id) => tensorGeo(objs[id], V[objs[id].of]).by));
      ids.forEach((id) => { P[id].rowTop = top; P[id].rowBot = bot; });
    };
    // one object as the hero of the shot (plots and planes bring their source and output docked at the sides)
    const heroOf = (id) => {
      const o = objs[id];
      if (o.kind === 'plot' || o.kind === 'plane') {
        if (o.kind === 'plane') hero(id, 980, 540, 1.6); else hero(id, 990, 560, 1.5);
        // a curve of a map op brings that op's input (left) and output (right); else the layer's z / h
        const mop = o.kind === 'plot' && (ops || []).find((q) => q.fn === 'map' && q.act === o.fn);
        const byKey = (key) => Object.keys(objs).find((q) => objs[q].of === key && objs[q].kind === 'tensor');
        if (mop && byKey(mop.of)) { side(byKey(mop.of), 'left', 0.75, 0.6); if (byKey(mop.out)) side(byKey(mop.out), 'right', 0.75, 0.6); }
        else {
          const kn = beat.steps.find((s) => s.verb === 'knob');
          side(kn ? lay.x : z, 'left', 0.75, 0.6);
          side(h, 'right', 0.75, 0.6);
        }
        P[id].f = 0;
        return;
      }
      // a tensor born from a picture: the camera pushes into the marked strip, the strip stands up as the tensor
      const mo = beat.steps.find((s) => s.verb === 'morph' && s.to === id && objs[s.from] && isPic(objs[s.from]));
      if (mo) {
        const io = objs[mo.from], N = io.n || 12, [sr, sc] = io.strip || [0, 0], cs = IMG.cell, s = 220 / cs;
        const lx = (sc + 1.5) * cs - (N * cs) / 2, ly = (sr + 0.5) * cs - (N * cs) / 2;
        P[mo.from] = { x: 960 - s * lx, y: 400 - s * ly, s, a: 1, f: 0, mode: 'strip', fo: 1, glide: true };
        hero(id, 960, 610);
      } else if (o.kind === 'bars') { const g = barsGeo(o, L.flat(V[o.of])); hero(id, 960, 560, Math.min(1.3, 1100 / g.w)); }
      else hero(id, 960, 560);
    };
    // several tensors side by side as one hero row (all in focus), `dockId` waiting faded on the left
    const rowOf = (ids, dockId) => {
      const x0 = dockId ? 540 : 140, x1 = 1820, gap = 130;
      const bxs = ids.map((id) => tensorBox(objs[id], V[objs[id].of], 'hero'));
      const tot = bxs.reduce((a, b) => a + b.l + b.r, 0) + gap * (ids.length - 1), s = Math.min(1, (x1 - x0) / tot);
      let x = (x0 + x1) / 2 - (tot * s) / 2;
      ids.forEach((id, k) => { P[id] = { x: x + bxs[k].l * s, y: 560, s, a: 1, f: 1, mode: 'hero' }; x += (bxs[k].l + bxs[k].r + gap) * s; });
      shareTop(ids);
      if (dockId) side(dockId, 'left');
    };
    switch (sh.kind) {
      case 'wide': level = sh.fan ? 'fan' : 'world'; crumb = []; break;
      case 'dive': {
        // into a block: its picture becomes the hero picture; a plot/plane is framed as its hero shot; a list of
        // tensors (the layer's parameters, e.g. ['W', 'b']) sits in one row with the arriving input docked left
        const blk = archBlock(objs, sh), inner = blk.inner;
        if (inner && !Array.isArray(inner) && isPic(objs[inner])) hero(inner, 960, 455);
        else if (inner && !Array.isArray(inner)) heroOf(inner);
        else if (inner) rowOf(inner, blk.in);
        crumb = prefix.concat([blk.label || sh.block]); level = 'inner'; beat.from = sh; break;
      }
      case 'rise': level = 'world'; crumb = []; break;
      case 'hero': heroOf(sh.id); crumb = crumbOf(sh.id); break;
      case 'dock': side(sh.dock, sh.side); hero(sh.id, sh.side === 'left' ? 1110 : 810, 560); crumb = crumbOf(sh.id); break;
      case 'meet': {
        // the pair sits in the top half; the column picture (x_j w_j terms) forms under it. Wide pairs are fitted.
        const ba = boxFor(objs[sh.a], V, 'meet'), bb = boxFor(objs[sh.b], V, 'meet');
        let xa = 690, xb = 1400, sm = 0.74;
        if (xa + ba.r * sm + 60 > xb - bb.l * sm || xa - ba.l * sm < 120 || xb + bb.r * sm > 1800) {
          const tot = ba.l + ba.r + bb.l + bb.r;
          sm = Math.min(0.74, 1500 / tot);
          xa = 960 - (tot * sm + 140) / 2 + ba.l * sm; xb = xa + (ba.r + bb.l) * sm + 140;
        }
        P[sh.a] = { x: xa, y: 385, s: sm, a: 1, f: 0, mode: 'meet' };
        P[sh.b] = { x: xb, y: 385, s: sm, a: 1, f: 0, mode: 'meet' };
        if (objs[sh.a].kind === 'tensor' && objs[sh.b].kind === 'tensor') shareTop([sh.a, sh.b]);
        crumb = crumbOf(sh.a); break;
      }
      case 'focus': {
        // the camera pushes in on one part of an object (a row, a column, a cell, a bar); the rest of it dims and
        // every other object fades to the back. The scene stays where the last shot left it.
        const base = prev && prev.level === 'inner' ? prev.posesEnd || prev.poses : null;
        if (base && base[sh.id]) for (const id in base) P[id] = { ...base[id], a: id === sh.id ? 1 : base[id].a * 0.3, f: 0 };
        else heroOf(sh.id);
        P[sh.id].f = 0;
        const fo = objs[sh.id], fp = P[sh.id], r = partRect(fo, V, fp, sh.part), R = labelRect(fo, V, fp);
        const fitPart = Math.min(600 / (r.y1 - r.y0 + 140), 1150 / (r.x1 - r.x0 + 220));
        // a question under the stage (closing q or think) keeps the bottom band clear too
        const bot = beat.spec && (beat.spec.q || beat.spec.think) ? FOC.botQ : FOC.bot;
        const fitObj = Math.min((1080 - FOC.top - bot) / (R.y1 - R.y0), FOC.w / (R.x1 - R.x0));
        const Z = Math.max(FOC.min, Math.min(sh.opts.zoom || 1.8, fitPart, fitObj));
        // centre on the part, then slide so the whole object (labels too) stays in view under the crumb band
        const clampC = (c, lo, hi) => (lo <= hi ? Math.max(lo, Math.min(hi, c)) : (lo + hi) / 2);
        const cx = clampC((r.x0 + r.x1) / 2, R.x1 - (960 - FOC.side) / Z, R.x0 + (960 - FOC.side) / Z);
        const cy = clampC((r.y0 + r.y1) / 2, R.y1 - (540 - bot) / Z, R.y0 + (540 - FOC.top) / Z);
        // an object too big to push in on (it would leave the frame) is lit in place: same camera, part glows
        cam = fitObj < FOC.min && !sh.opts.zoom ? { zoom: 1, cx: 960, cy: 540 } : { zoom: Z, cx, cy };
        crumb = crumbOf(sh.id).concat(sh.part ? [partName(sh.part, fo)] : []);
        break;
      }
      case 'stage': {
        const out = stageLayout(sh, objs, V, P, needsLine(beat));
        if (out.dock) side(out.dock, 'left');
        crumb = prev && prev.level === 'inner' && prev.crumb && prev.crumb.length > 1 ? prev.crumb.slice(0, 2) : crumbOf(out.first);
        beat.stageOps = out.ops;
        break;
      }
      case 'close': {
        // camera 1.4x, composed on the stage: W small at the top as context; x big in the centre (numbers ~97 px).
        // Row r of W turns and stands left of x, products form on the right. b and z wait off stage; during addBias
        // the camera pans CL.pan px right: x, b, z then sit evenly across the stage at the same big scale.
        const Z = 1.4, wx = (sx) => 960 + (sx - 960) / Z, wy = (sy) => 540 + (sy - 540) / Z, s = CL.eff / Z, P0x = 960 - CL.pan;
        P[sh.id] = { x: wx(960), y: wy(190), s: 0.56 / Z, a: 1, f: 0, mode: 'close', row: sh.row };
        P[lay.x] = { x: wx(960), y: wy(CL.y), s, a: 1, f: 0, mode: 'zoom' };
        P[lay.b] = { x: wx(P0x + 2 * CL.pan), y: wy(CL.y), s, a: 0, f: 0, mode: 'zoom', row: sh.row };
        P[z] = { x: wx(P0x + 3 * CL.pan), y: wy(CL.y), s, a: 0, f: 0, mode: 'zoom', row: sh.row };
        shareTop([lay.x, lay.b, z]);
        cam = { zoom: Z, cx: 960, cy: 540 };
        beat.pan = { cam: { zoom: Z, cx: 960 + CL.pan / Z, cy: 540 }, a: { [lay.b]: 1, [z]: 1, [sh.id]: 0 } };
        crumb = crumbOf(sh.id).concat([`n${sh.row + 1}`]); break;
      }
      case 'pull': {
        // one line W x + b = z at s 0.7: equal gaps between the objects (symbols included), one top baseline
        const ids = [lay.W, lay.x, lay.b, z], s = 0.7, y = 400;
        ids.forEach((id) => (P[id] = { x: 0, y, s, a: 1, f: 0, mode: 'compact', row: id === lay.W ? sh.row : undefined }));
        const bxs = ids.map((id) => tensorBox(objs[id], V[objs[id].of], 'compact'));
        const ws = bxs.map((bx) => (bx.l + bx.r) * s);
        const total = 1720, gap = (total - ws.reduce((a, b) => a + b, 0)) / (ids.length - 1);
        let x = 960 - total / 2;
        ids.forEach((id, i) => { P[id].x = x + bxs[i].l * s; x += ws[i] + gap; });
        shareTop(ids);
        beat.ops = true;
        if (beat.steps.some((st) => st.verb === 'activate')) {
          for (const st of beat.steps) {
            if (st.verb !== 'activate' || st.row === 'plane') continue;
            const plotId = (st.opt && st.opt.plot) || 'relu';
            if (objs[plotId] || plotId === 'relu') {
              P[plotId] = { x: 1560, y: 850, s: 0.75, a: 1, f: 0, mode: 'mini' };   // 360 px wide
            }
          }
        }
        crumb = prefix.concat([(objs[lay.W] && objs[lay.W].block) || 'dense', `n${sh.row + 1}`]); break;
      }
      default:
    }
    // a calc that writes a line under the stage lifts the shot to make room for it
    if (needsLine(beat) && ['hero', 'dock', 'dive'].includes(sh.kind)) for (const id in P) if (P[id] && P[id].mode !== 'mini') P[id].y -= LIFT;
    return { poses: P, level, crumb, cam };
  }

  // ---------- film frame ----------
  function drawFilm(S, t, les) {
    if (typeof S.focus === 'function') S.focus({ dim: 1 });   // V5: glows light, never dim; the film owns its fades
    const beat = les.beatAt(t);
    const prevBeat = beat.k > 0 ? les.beats[beat.k - 1] : null;
    const u = t - beat.t0;
    const d = dataAt(les, t, beat);
    const V = les.values(d);
    const ctx = { S, t, u, les, beat, prevBeat, V, d, objs: les.spec.objects, lay: les.spec.layer || {}, pose: {}, chips: {}, chipParts: {}, dark: !!les.dark };
    const mv = ease(seg(t, beat.mv0, beat.mv1));
    ctx.mv = mv;
    // a focus shot lights one part of one object; leaving it, the light fades while the camera pulls back
    const fsh = beat.shot.kind === 'focus' ? beat.shot : null, psh = prevBeat && prevBeat.shot.kind === 'focus' ? prevBeat.shot : null;
    ctx.focus = fsh ? { id: fsh.id, part: fsh.part, k: mv } : psh ? { id: psh.id, part: psh.part, k: 1 - mv } : null;
    const P0 = prevBeat ? prevBeat.posesEnd || prevBeat.poses : {}, P1 = beat.poses;
    const crossLevel = prevBeat && prevBeat.level !== beat.level;
    const declared = mv > 0 && mv < 1 && (crossLevel || beat.shot.kind === 'dive' || beat.shot.kind === 'close' || beat.shot.kind === 'pull');
    if (declared) S.transition(beat.shot.kind);

    // camera of the inner layer: eased between shots, then a slow push-in during the hold
    const c0 = prevBeat && prevBeat.level === 'inner' ? (prevBeat.settle ? prevBeat.settle.cam : prevBeat.pan ? prevBeat.pan.cam : prevBeat.cam) : beat.cam, c1 = beat.cam;
    const creep = 1 + F.creep * seg(t, beat.mv1, beat.t1);
    const cam = { zoom: lerp(c0.zoom, c1.zoom, mv), cx: lerp(c0.cx, c1.cx, mv), cy: lerp(c0.cy, c1.cy, mv) };
    // in-shot camera pan (close: brings b and z in while the bias joins)
    const pst = beat.pan && beat.steps.find((s) => s.verb === 'addBias');
    const pk = pst ? ease(seg(t, pst.t0, pst.t0 + pst.dur * 0.25)) : 0;
    if (pk > 0) { cam.zoom = lerp(cam.zoom, beat.pan.cam.zoom, pk); cam.cx = lerp(cam.cx, beat.pan.cam.cx, pk); cam.cy = lerp(cam.cy, beat.pan.cam.cy, pk); }
    if (pk > 0 && pk < 1) S.transition('pan');
    // the work line is gone: glide to the centred, pushed-in camera
    const sk = beat.settle ? ease(seg(t, beat.settle.t, beat.settle.t + SETTLE.dur)) : 0;
    if (sk > 0) { const sc = beat.settle.cam; cam.zoom = lerp(cam.zoom, sc.zoom, sk); cam.cx = lerp(cam.cx, sc.cx, sk); cam.cy = lerp(cam.cy, sc.cy, sk); }
    if (sk > 0 && sk < 1) S.transition('pan');
    cam.zoom *= creep;

    // world level (architecture): wide shots, and the first part of a dive
    // the title card owns the whole stage: the architecture fades with everything else while it shows
    const titleA = beat.title ? 1 - seg(u, 0, 0.28) * (1 - seg(u, F.title + 0.05, F.title + 0.5)) : 1;   // back only once the title is gone
    if ((beat.level === 'world' || beat.shot.kind === 'dive' || (prevBeat && prevBeat.level === 'world' && mv < 1)) && titleA > 0.01) S.g({ a: titleA }, () => drawWorld(S, ctx));

    // inner level (during a dive / rise it follows the world camera: it grows out of / sinks into its block)
    const dc = diveCam(ctx);
    let innerA = 1, innerS = 1;
    if (dc && !dc.rise) innerA = dc.pic ? seg(dc.p, 0.72, 0.95) : seg(dc.p, 0.48, 0.84);
    if (dc && dc.rise) innerA = 1 - seg(dc.p, 0.08, 0.55);
    if (beat.level === 'fan') { innerA = 1 - seg(t, beat.mv0 + 0.15, beat.mv0 + 1.0); innerS = lerp(1, 0.7, ease(seg(t, beat.mv0, beat.mv0 + 0.9))); }
    if (beat.level !== 'fan' && prevBeat && prevBeat.level === 'fan') { innerA = seg(t, beat.mv0 + 0.1, beat.mv0 + 0.85); innerS = lerp(1.15, 1, mv); }
    if (beat.level === 'world' && beat.shot.kind !== 'dive' && !(dc && dc.rise)) innerA = 0;
    innerA *= titleA;   // the title card owns the stage
    if (innerA > 0.01) {
      const ids = new Set([...Object.keys(P0), ...Object.keys(P1)].filter((id) => ctx.objs[id] && ctx.objs[id].kind !== 'arch'));
      for (const id of ids) {
        const a = prevBeat && prevBeat.level !== 'world' ? P0[id] : null, b = P1[id];
        let p;
        if (a && b) {
          // shared objects move; a long move arcs down under the others (up when it ends low) and shrinks
          // so it passes by, not through, the others
          const dd = b.glide || b.mode === 'dock' ? 0 : Math.hypot(b.x - a.x, b.y - a.y), arc = dd > 420 ? Math.sin(Math.PI * mv) : 0;
          p = { ...b, x: lerp(a.x, b.x, mv), y: lerp(a.y, b.y, mv) + (b.y > 700 ? -1 : 1) * Math.min(340, dd * 0.4) * arc, s: lerp(a.s, b.s, mv) * (1 - 0.45 * arc), a: lerp(a.a, b.a, mv), f: lerp(a.f, b.f, mv), fo: lerp(a.fo || 0, b.fo || 0, mv), modeFrom: a.mode, modeK: mv };
          if (arc > 0.05) S.transition('move');
        }
        else if (b) { const q = seg(mv, 0.3, 0.8); p = { ...b, y: b.y + 40 * (1 - q), a: b.a * q, s: b.s * lerp(0.94, 1, q), born: true }; }
        else { const q = seg(mv, 0, 0.5); p = { ...a, a: a.a * (1 - q), s: a.s * lerp(1, 0.88, q) }; }
        // a tensor born from a picture is revealed by the morph itself
        const mo = beat.steps.find((st) => st.verb === 'morph' && st.to === id && isPic(ctx.objs[st.from]));
        if (mo) p = { ...p, a: (P1[id] || p).a, y: (P1[id] || p).y, s: (P1[id] || p).s, born: false };
        if (pk > 0 && beat.pan.a[id] != null) p = { ...p, a: lerp(p.a, beat.pan.a[id], pk) };
        ctx.pose[id] = p;
      }
      ctx.lit = litMap(ctx);
      ctx.chipGlow = chipGlowOf(ctx);
      ctx.rowOut = rowOutOf(ctx);
      const kz = dc ? dc.kz : 1, fx = dc ? dc.tx - kz * 960 : 0, fy = dc ? dc.ty - kz * 455 : 0;
      const Zs = cam.zoom * innerS * kz, gx = fx + kz * (960 - cam.zoom * innerS * cam.cx), gy = fy + kz * (540 - cam.zoom * innerS * cam.cy);
      ctx.camZ = Zs;
      ctx.toScreen = (q) => (q ? [gx + Zs * q[0], gy + Zs * q[1]] : null);
      const flights = dc && !dc.rise ? edgeFlights(ctx, dc) : [];
      ctx.numA = {};
      for (const f of flights) { const prev = ctx.numA[f.id]; ctx.numA[f.id] = (i, j) => (i === f.i && (j || 0) === f.j ? seg(f.k, 0.9, 1) : prev ? prev(i, j) : 1); }
      S.g({ x: gx, y: gy, scale: Zs, a: innerA * (1 - 0.8 * qPauseDim(ctx)) }, () => {
        if (ctx.focus && ctx.focus.k > 0.01 && ctx.pose[ctx.focus.id]) partGlow(S, ctx);
        for (const id of ids) {
          const p = ctx.pose[id];
          if (!p || p.a <= 0.01) continue;
          const o = ctx.objs[id];
          if (p.f > 0.02) focusGlow(S, ctx, id, p);
          S.g({ x: p.x, y: p.y, scale: p.s, a: p.a }, () => (FDRAW[o.kind] || (() => {}))(S, o, ctx, p));
        }
        // the operators of a stage line (+, ×, =, ...) between its objects
        const sameOps = prevBeat && JSON.stringify(prevBeat.stageOps || null) === JSON.stringify(beat.stageOps || null);
        const opsAt = (b, a) => { if (b && b.stageOps && a > 0.01) for (const q of b.stageOps) S.math(q.x, q.y, q.tex, { size: q.size, a: a * q.a }); };
        opsAt(beat, sameOps ? 1 : seg(mv, 0.45, 1));
        if (prevBeat && !sameOps && mv < 1) opsAt(prevBeat, 1 - seg(mv, 0, 0.4));
        if (beat.ops && mv > 0.5) drawOps(S, ctx, seg(mv, 0.5, 1));
        // persistent folded plane
        if (ctx.pose.plane && !beat.steps.some((s) => s.verb === 'activate' && s.row === 'plane') && les.beats.some((bb) => bb.k < beat.k && bb.steps.some((s) => s.verb === 'activate' && s.row === 'plane'))) foldPlane(S, {}, 1, ctx);
        for (const st of beat.steps) {
          if (t < st.t0 || !FOVER[st.verb] || SCREEN_VERBS[st.verb]) continue;
          FOVER[st.verb](S, st, cl01((t - st.t0) / st.dur), ctx);
        }
        // a worked line the last shot left on screen (the column picture) fades out while the camera moves on
        const la = prevBeat && mv < 1 ? 1 - seg(mv, 0, 0.45) : 0;
        if (la > 0.01) S.g({ a: la }, () => { for (const st of prevBeat.steps) if (LINGER[st.verb]) FOVER[st.verb](S, st, 1, ctx); });
      });
      // the worked line lives in stage space (under the stage centre), not in the camera's world
      S.g({ a: innerA }, () => {
        for (const st of beat.steps) if (t >= st.t0 && SCREEN_VERBS[st.verb]) FOVER[st.verb](S, st, cl01((t - st.t0) / st.dur), ctx);
      });
      // diving into a layer: each weight lifts off its edge of the net (each bias off its neuron) into its cell
      for (const f of flights) {
        const to = ctx.toScreen(cellAt(ctx, f.id, f.i, f.j));
        if (!to) continue;
        const pre = seg(f.k, -0.5, 0) * (f.k <= 0 ? 1 : 0);
        if (pre > 0.01) S.label(f.from[0], f.from[1], fmt(f.val), { font: 'num', size: 40, c: f.c, a: pre, preserveCase: true });
        flyTrail(S, f.from, to, f.k, fmt(f.val), f.c, [40, Math.max(36, NUMS.k * NUMS.mat * ctx.pose[f.id].s * Zs)], 40);
      }
    }
    if (beat.level === 'fan') for (const st of beat.steps) if (st.verb === 'fanOut' && t >= beat.mv0) FOVER.fanWave(S, st, cl01((t - st.t0) / st.dur), ctx);
    if (prevBeat && prevBeat.level === 'fan' && beat.level !== 'fan' && mv < 1) {
      const fst = prevBeat.steps.find((st) => st.verb === 'fanOut');
      if (fst) FOVER.fanWave(S, fst, 1, ctx, 1 - seg(t, beat.mv0, beat.mv0 + 0.9));
    }

    // chrome: title card, breadcrumb, think card
    if (beat.title) {
      const a = seg(u, 0.3, 0.62) * (1 - seg(u, F.title - 0.5, F.title));   // in only once the stage is clear
      if (a > 0.01) S.g({ a, dim: false }, () => {
        S.label(960, 520, beat.title, { size: 120, font: 'display', id: 'title' });
        S.line(960 - 160 * ease(seg(u, 0.4, 1.0)), 610, 960 + 160 * ease(seg(u, 0.4, 1.0)), 610, { c: 'c1', w: 14 });
      });
    }
    drawCrumb(S, ctx);
    drawThink(S, ctx);
  }

  // Focus: a soft glow in the object's colour (ink objects glow c3): 4 stacked faint ellipses around its box,
  // drawn before the object. Night: a little stronger, so it reads as equally faint on the dark paper.
  function focusGlow(S, ctx, id, p) {
    const o = ctx.objs[id], bx = boxFor(o, ctx.V, p.mode, p), pad = 34, c = o.c && o.c !== 'ink' ? o.c : 'c3';
    const x0 = p.x - bx.l * p.s - pad, x1 = p.x + bx.r * p.s + pad, y0 = p.y - bx.t * p.s - pad, y1 = p.y + bx.b * p.s + pad;
    const mi = morphInto(ctx, id), a = p.f * p.a * (mi == null ? 1 : seg(mi, 0.8, 1));
    if (a <= 0.01) return;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2 + 60, ry = (y1 - y0) / 2 + 40, per = ctx.dark ? FOCUS.night : FOCUS.day;
    [1, 0.85, 0.7, 0.55].forEach((k) => S.path(Array.from({ length: 64 }, (_, i) => { const q = (i / 64) * Math.PI * 2; return [cx + rx * k * Math.cos(q), cy + ry * k * Math.sin(q)]; }),
      { closed: true, c, fc: c, fill: 'solid', w: 0, off: false, a: per * a }));
  }
  const FOCUS = { day: 0.018, night: 0.03 };

  // one cell as a pale felt tile (the owner's board look): object-colour outline, flat shade fill
  const TILEA = 0.6;
  function tile(S, cx, cy, tw, th, bc, tc, a) {
    const x0 = cx - tw / 2 + 4, y0 = cy - th / 2 + 4, w = tw - 8, h = th - 8;
    S.rect(x0 + 3, y0 + 4, w - 6, h - 8, { c: bc, fc: tc, fill: 'shade', shadeFlat: 0.09, fillAlpha: 0.75, w: 2.6, r: 12, a: TILEA * a });
  }

  // ---------- tensor: the kit's vector/latent column, grown to a matrix ----------
  function tensorGeo(o, v) {
    const n = v.length, m = v[0].length, tw = m === 1 ? TILE.col : TILE.mat, th = TILE.h;
    const gw = m * tw, gh = n * th;
    return { n, m, tw, th, gw, gh, bx: gw / 2 + 18, by: gh / 2 + 14, cell: (i, j) => [-gw / 2 + tw / 2 + j * tw, -gh / 2 + th / 2 + i * th] };
  }
  // how far above the centre the top line starts (before the name), in local units
  function tensorTopOf(o, v, mode) {
    const G = tensorGeo(o, v), lb = LAB[mode] || {};
    return G.by + (o.colTex && lb.col ? 70 : 0);
  }
  function symEm(s) {
    if (!s) return 0;
    const raw = String(s).trim();
    const frac = /\\d?frac\s*\{([^}]*)\}\s*\{([^}]*)\}/.exec(raw);
    if (frac) {
      const rest = raw.replace(frac[0], '');
      return Math.max(symEm(frac[1]), symEm(frac[2])) * 0.85 + 0.3 + symEm(rest);
    }
    const subSup = (raw.match(/[_^](?:\{[^}]*\}|.)/g) || []).join('');
    const main = raw
      .replace(/[_^](?:\{[^}]*\}|.)/g, '')
      .replace(/\\(?:cdot|times|div|pm|mp|to|rightarrow)\b/g, '*')
      .replace(/\\(?:vec|hat|bar|tilde|mathbf|mathrm|text|ca|cb|cc|cd|mu)\s*\{([^}]*)\}/g, '$1')
      .replace(/\\[a-zA-Z]+/g, 'x')
      .replace(/[{}\\]/g, '')
      .replace(/\s+/g, '');
    const subClean = subSup.replace(/[_^{}\\]/g, '').replace(/\s+/g, '');
    const em = main.length * 0.56 + subClean.length * 0.34;
    return Math.max(0.62, em);
  }
  function tensorBox(o, v, mode, p) {
    const G = tensorGeo(o, v), lb = LAB[mode] || {};
    const top = (p && p.rowTop) || tensorTopOf(o, v, mode);
    return {
      l: G.bx + (lb.sym && o.sym ? 30 + lb.sym * symEm(o.sym) : (lb.sym ? 30 + lb.sym * 0.62 : 0)),
      r: G.bx + (lb.side && o.rowTex ? 130 : 0),
      t: top + (lb.name ? lb.name * 1.3 : 0) + (lb.symTop ? lb.symTop * 1.05 : 0),
      b: ((p && p.rowBot) || G.by) + 8 + (lb.chip ? lb.chip * 1.5 : 0),
    };
  }
  function boxFor(o, V, mode, p) {
    if (o.kind === 'tensor') return tensorBox(o, V[o.of], mode, p);
    if (isPic(o)) { const w = (o.n || 12) * IMG.cell; return { l: w / 2, r: w / 2, t: w / 2, b: w / 2 + 110 }; }
    if (o.kind === 'plot' || o.kind === 'plane') { const w = o.w || 440, hh = o.h || 330; return { l: w / 2 + 30, r: w / 2 + 90, t: hh / 2 + 80, b: hh / 2 + 50 }; }
    if (o.kind === 'bars') { const G = barsGeo(o, L.flat(V[o.of])); return { l: G.w / 2 + 40 + (o.sym ? Math.max(160, 70 + 130 * symEm(o.sym)) : 0), r: G.w / 2 + 40, t: G.H / 2 + 150, b: G.H / 2 + (o.rowTex ? 100 : 40) }; }
    return { l: 200, r: 200, t: 200, b: 200 };
  }
  // the picture's line under it: NAME + size chip, centred on x
  function nameChip(S, x, y, name, chip, size, csize, tc, a) {
    const nw = name ? name.length * size * 0.76 : 0, cw = chip.replace(/\\times|[{}\\]/g, '').length * csize * 0.52 + 34;
    const gap = name ? size * 0.55 : 0, x0 = x - (nw + gap + cw) / 2;
    if (name) S.label(x0, y, name, { size, anchor: 'start', a });
    const cx = x0 + nw + gap + cw / 2;
    S.tag(cx, y, chip, { math: true, size: csize, c: tc, rot: -2, a });
    return [cx, y, cw];
  }

  // a shape chip in three parts (rows, ×, cols) so each size can be lit on its own; muted like the kit's chips
  function shapeChipAt(x, y, r, c, size) {
    const gx = size * 0.42, rs = String(r), cs = String(c);
    return { r: [x - gx - 0.27 * size * rs.length, y], c: [x + gx + 0.27 * size * cs.length, y], gx };
  }
  // gl = { r, c }: how much each size digit is lit (a soft glow behind it, the digit turns to the answer colour)
  function shapeChip(S, x, y, r, c, size, a, gl) {
    const at = shapeChipAt(x, y, r, c, size), g = gl || {};
    glowDisc(S, at.r, size, (g.r || 0) * a);
    glowDisc(S, at.c, size, (g.c || 0) * a);
    const part = (px, val, k, anchor) => {
      if (k < 0.99) S.math(px, y, `\\mu{${val}}`, { size, anchor, a: a * (1 - k) });
      if (k > 0.01) S.math(px, y, tex('c3', String(val)), { size, anchor, a: a * k });
    };
    part(x - at.gx, r, g.r || 0, 'end');
    S.math(x, y, '\\mu{\\times}', { size, a });
    part(x + at.gx, c, g.c || 0, 'start');
    return at;
  }
  // a soft glow: stacked faint discs in the answer colour
  function glowDisc(S, at, size, k) {
    if (!at || k <= 0.01) return;
    [1, 0.76, 0.52, 0.3].forEach((f) => S.circle(at[0], at[1], size * 0.82 * f, { c: 'c3', fc: 'c3', fill: 'solid', w: 0, off: false, a: 0.12 * Math.min(1, k) }));
  }
  // which size digits are lit now (the shape check of a meet shot)
  function chipGlowOf(ctx) {
    const out = {}, st = ctx.beat.steps.find((s) => s.verb === 'shapeCheck');
    if (!st || ctx.t < st.t0) return out;
    const k = SC((ctx.t - st.t0) / st.dur);
    out[st.A] = { c: k.inner, r: k.outer };
    out[st.B] = { r: k.inner, c: k.outer };
    return out;
  }
  // shape check timing: the inner sizes light and hold, then the outer sizes and the new shape light together
  const SC = (p) => ({ inner: seg(p, 0, 0.12) * (1 - seg(p, 0.38, 0.52)), outer: seg(p, 0.44, 0.56) * (1 - seg(p, 0.84, 1)), res: seg(p, 0.44, 0.58) });
  // the column-picture line under the meet pair: one slot per column of W, then the slot for W x
  function colGeo(ctx, st) {
    const W = ctx.V[ctx.objs[st.A].of], n = W[0].length, m = W.length;
    const sp = Math.min(CM.sp, 1480 / n), th = Math.min(CM.th, 300 / m), num = Math.min(CM.num, th * 0.56);
    const xs = [];
    for (let k = 0; k <= n; k++) xs.push(960 + (k - n / 2) * sp);
    const ry = (i) => CM.y + (i - (m - 1) / 2) * th;
    return { n, m, sp, xs, ry, tw: CM.tw, th, num, top: CM.y - (m * th) / 2 };
  }
  function colBrackets(S, cx, G, c, a) {
    if (a <= 0.01) return;
    const bx = G.tw / 2 + 12, by = (G.m * G.th) / 2 + 8, arm = 20, br = { c, w: 5, a };
    S.line(cx - bx + arm, CM.y - by, cx - bx, CM.y - by, br); S.line(cx - bx, CM.y - by, cx - bx, CM.y + by, br); S.line(cx - bx, CM.y + by, cx - bx + arm, CM.y + by, br);
    S.line(cx + bx - arm, CM.y - by, cx + bx, CM.y - by, br); S.line(cx + bx, CM.y - by, cx + bx, CM.y + by, br); S.line(cx + bx, CM.y + by, cx + bx - arm, CM.y + by, br);
  }

  const FDRAW = {
    tensor(S, o, ctx, p) {
      const v = ctx.V[o.of], G = tensorGeo(o, v), col = G.m === 1, mode = p.mode, lb = LAB[mode] || {};
      const c = o.c || 'ink', tc = c === 'ink' ? 'c3' : c, bc = c === 'ink' ? 'ink' : c;
      const lit = ctx.lit[o.id] || (() => 0);
      const mi = morphInto(ctx, o.id);   // a tensor standing up from a picture: frame first, cells at the hand-off
      const frameA = mi == null ? 1 : seg(mi, 0.72, 0.95), cellsOn = mi == null || mi >= 0.93;
      const out = ctx.rowOut && ctx.rowOut.id === o.id ? ctx.rowOut : null;
      const fp = ctx.focus && ctx.focus.id === o.id && ctx.focus.part ? ctx.focus : null;
      const fa = (i, j) => (fp && !partHas(fp.part, i, j) ? lerp(1, 0.2, fp.k) : 1);
      // brackets in the identity colour
      const bx = G.bx, by = G.by, arm = 30, br = { c: bc, w: 7, draw: p.born ? ctx.mv : 1, a: frameA };
      S.line(-bx + arm, -by, -bx, -by, br); S.line(-bx, -by, -bx, by, br); S.line(-bx, by, -bx + arm, by, br);
      S.line(bx - arm, -by, bx, -by, br); S.line(bx, -by, bx, by, br); S.line(bx, by, bx - arm, by, br);
      if (cellsOn) {
        for (let i = 0; i < G.n; i++) {
          const rowA = p.row != null && i !== p.row ? (mode === 'close' || mode === 'zoom' ? 0.16 : 1) : 1;
          const outA = out && i === out.row ? 1 - 0.85 * out.k : 1;
          for (let j = 0; j < G.m; j++) {
            const [cx, cy] = G.cell(i, j);
            const inP = fp && partHas(fp.part, i, j), dimA = fa(i, j);
            const L1 = Math.max(lit(i, j) * rowA, inP ? 0.55 * fp.k : 0), pulse = landPulse(ctx, o.id, i, j), shown = cellFilled(ctx, o, i, j);
            const x0 = cx - G.tw / 2 + 4, y0 = cy - G.th / 2 + 4, w = G.tw - 8, h = G.th - 8;
            tile(S, cx, cy, G.tw, G.th, bc, tc, rowA * outA * frameA * dimA);
            // the active cell: a stronger tint on top
            if (L1 > 0.01) {
              S.rect(x0, y0, w, h, { w: 0, fill: 'solid', fc: tc, fillAlpha: 0.32 * L1, off: false, r: 8 });
              S.rect(x0, y0, w, h, { c: tc, w: 'mark', fill: null, r: 8, a: L1 });
            }
            if (pulse.flash > 0.01) S.rect(x0, y0, w, h, { w: 0, fill: 'solid', fc: tc, fillAlpha: 0.5 * pulse.flash, off: false, r: 8 });
            S.g({ x: cx, y: cy, scale: 1 + 0.07 * pulse.bump, a: rowA * outA * dimA }, () => {
              const nA = ctx.numA && ctx.numA[o.id] ? ctx.numA[o.id](i, j) : 1;
              if (shown * nA > 0.01) S.label(0, 2, fmt(v[i][j]), { font: 'num', size: NUMS.k * (col ? NUMS.col : NUMS.mat), c: 'ink', a: shown * nA, preserveCase: true });
              if (shown < 0.99 && o.blank && !o.quiet) S.label(0, 2, '?', { size: 66, c: 'mute', a: 1 - shown });
            });
          }
        }
      }
      // labels: symbol LEFT (or on top in the zoomed calc), index notation RIGHT / over columns, NAME + shape on TOP
      const sym = tex(o.c, o.sym), chip = shapeTex(v);
      const top = p.rowTop || tensorTopOf(o, v, mode);
      const nameA = frameA;
      if (lb.sym) S.math(-bx - 30, 0, sym, { size: lb.sym, anchor: 'end', a: frameA });
      if (lb.symTop) S.math(0, -top - 72, sym, { size: lb.symTop, a: frameA });
      const rowDim = (i) => (fp && fp.part.row != null && i !== fp.part.row ? lerp(1, 0.25, fp.k) : 1), colDim = (j) => (fp && fp.part.col != null && j !== fp.part.col ? lerp(1, 0.25, fp.k) : 1);
      if (lb.col && o.colTex) for (let j = 0; j < G.m; j++) S.math(G.cell(0, j)[0], -by - 44, o.colTex.replace('#', j + 1), { size: 58, a: frameA * colDim(j) });
      if (lb.side && o.rowTex) for (let i = 0; i < G.n; i++) S.math(bx + 34, G.cell(i, 0)[1], o.rowTex.replace('#', i + 1), { size: 60, anchor: 'start', a: frameA * rowDim(i) });
      // NAME alone on top, centred; the shape centred under the matrix in muted math (one baseline per row)
      if (lb.name) S.label(0, -top - lb.name * 0.85, (o.role || '').toUpperCase(), { size: lb.name, a: nameA });
      if (lb.chip) {
        const ms = Math.round(lb.chip * 0.85), yb = (p.rowBot || by) + ms * 1.05;
        const cp = shapeChip(S, 0, yb, v.length, v[0].length, ms, nameA, ctx.chipGlow && ctx.chipGlow[o.id]);
        ctx.chips[o.id] = [p.x, p.y + p.s * yb, p.s * ms * 1.8];
        // where each size digit sits (camera world), so a calc can light the inner / outer sizes
        const w = (q) => [p.x + p.s * q[0], p.y + p.s * q[1]];
        ctx.chipParts[o.id] = { r: w(cp.r), c: w(cp.c), size: ms * p.s, rows: v.length, cols: v[0].length };
      }
    },

    // a small picture: ink density per pixel (natural tones), thin grid, felt frame; the strip x comes from is boxed
    image(S, o, ctx, p) {
      const N = o.n || 12, cs = IMG.cell, half = (N * cs) / 2, P = picture(o, L.flat(ctx.V[o.of]));
      const mp = morphFrom(ctx, o.id), allA = mp == null ? 1 : 1 - seg(mp, 0.32, 0.7);
      if (allA <= 0.01) return;
      const [sr, sc] = o.strip || [0, 0], k = o.strip ? 3 : 0;
      const otherA = lerp(1, 0.3, p.fo || 0);
      const inStrip = (r, c) => o.strip && r === sr && c >= sc && c < sc + k;
      S.g({ a: allA }, () => {
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
          const st = inStrip(r, c);
          if (st && mp != null && mp > 0.3) continue;   // the strip is now drawn by the morph
          const x = -half + c * cs, y = -half + r * cs;
          S.poly([[x - 0.3, y - 0.3], [x + cs + 0.3, y - 0.3], [x + cs + 0.3, y + cs + 0.3], [x - 0.3, y + cs + 0.3]],
            { c: 'ink', fc: 'ink', fill: 'solid', w: 0, off: false, wobble: 0, sharp: true, fillAlpha: picA(ctx, P[r][c]), a: st ? 1 : otherA });
        }
        for (let i = 1; i < N; i++) {
          S.line(-half + i * cs, -half, -half + i * cs, half, { c: 'ink', w: 1.2, a: 0.16 * otherA, wobble: 0 });
          S.line(-half, -half + i * cs, half, -half + i * cs, { c: 'ink', w: 1.2, a: 0.16 * otherA, wobble: 0 });
        }
        S.rect(-half, -half, 2 * half, 2 * half, { c: 'ink', fill: null, w: 'mark', a: otherA });
        if (o.strip && !(mp != null && mp > 0.3)) S.rect(-half + sc * cs - 6, -half + sr * cs - 6, k * cs + 12, cs + 12, { c: 'c1', fill: null, w: 'mark' });
        // name + shape under the picture (hero only)
        const la = 1 - (p.fo || 0);
        if (la > 0.01) nameChip(S, 0, half + 74, (o.role || 'image').toUpperCase(), `${N}{\\times}${N}`, 54, 60, 'c1', la);
      });
    },

    plot(S, o, ctx, p) {
      const g = plotGeo(o);
      const mini = p.mode === 'mini';
      const ax = { c: 'ink', w: mini ? 'hero' : 'mark' };
      S.arrow(g.px(g.xr[0]) - 10, g.py(0), g.px(g.xr[1]) + 30, g.py(0), ax);
      S.arrow(g.px(0), g.py(g.yr[0]) + 10, g.px(0), g.py(g.yr[1]) - 30, ax);
      if (!o.fn || o.fn === 'relu') {
        S.line(g.px(g.xr[0]), g.py(0), g.px(0), g.py(0), { c: 'c3', w: mini ? 16 : 'hero' });
        const top = Math.min(g.xr[1], g.yr[1]);
        S.line(g.px(0), g.py(0), g.px(top), g.py(top), { c: 'c3', w: mini ? 16 : 'hero' });
      } else for (const pts of curvePts(L.act[o.fn], g.xr, g.yr, g.px, g.py)) S.path(pts, { c: 'c3', w: mini ? 16 : 'hero' });
      if (!mini) {
        S.math(g.px(g.xr[1]) + 60, g.py(0), o.xl || 'z', { size: 44, anchor: 'start' });
        if (o.tex) S.math(g.px(0) - 20, g.py(g.yr[1]) - 66, o.tex, { size: 40, anchor: 'start' });
        S.line(g.px(1), g.py(0) - 9, g.px(1), g.py(0) + 9, { c: 'ink', w: 'guide' });
        S.label(g.px(1), g.py(0) + 36, '1', { size: 34, c: 'mute' });
        // the y tick: 1, or a round value high up the axis when 1 would sit on the curve's flat start (e.g. exp)
        const yt = g.yr[1] >= 4 ? Math.max(2, Math.round(g.yr[1] * 0.6)) : 1;
        S.line(g.px(0) - 9, g.py(yt), g.px(0) + 9, g.py(yt), { c: 'ink', w: 'guide' });
        S.label(g.px(0) - 26, g.py(yt), String(yt), { size: 34, c: 'mute', anchor: 'end' });
      } else S.label(g.px(g.xr[0]), -g.h / 2 - 30, o.label || (o.fn && o.fn !== 'relu' ? o.fn : 'ReLU'), { size: 72, c: 'mute', anchor: 'start', preserveCase: true });
    },

    // a vector as bars: height = value (bars rise when a value lands), value over each bar, index under it,
    // the role on top, the symbol on the left. Negative values hang under the baseline.
    bars(S, o, ctx, p) {
      const v = L.flat(ctx.V[o.of]), G = barsGeo(o, v), c = o.c || 'c3', bc = c === 'ink' ? 'ink' : c, tc = c === 'ink' ? 'c3' : c;
      const lit = ctx.lit[o.id] || (() => 0);
      const fp = ctx.focus && ctx.focus.id === o.id && ctx.focus.part ? ctx.focus : null;
      S.line(-G.w / 2 - 30, G.y0, G.w / 2 + 30, G.y0, { c: 'ink', w: 'mark' });
      v.forEach((val, i) => {
        const x = G.x(i), grow = growOf(ctx, o, i), pulse = landPulse(ctx, o.id, i, 0), up = val >= 0;
        const inP = fp && partHas(fp.part, i, 0), dimA = fp && !inP ? lerp(1, 0.2, fp.k) : 1;
        const hgt = G.h(val) * grow, L1 = Math.max(lit(i, 0), inP ? 0.55 * fp.k : 0);
        S.g({ a: dimA }, () => {
          if (Math.abs(hgt) > 2) {
            const y0 = up ? G.y0 - hgt : G.y0;
            S.rect(x - G.bw / 2, y0, G.bw, Math.abs(hgt), { c: bc, fc: tc, fill: 'shade', shadeFlat: 0.09, fillAlpha: 0.75, w: 2.6, r: 8 });
            if (L1 > 0.01) S.rect(x - G.bw / 2 + 4, y0 + 4, G.bw - 8, Math.max(2, Math.abs(hgt) - 8), { w: 0, fill: 'solid', fc: tc, fillAlpha: 0.32 * L1, off: false, r: 6 });
            if (pulse.flash > 0.01) S.rect(x - G.bw / 2 + 4, y0 + 4, G.bw - 8, Math.max(2, Math.abs(hgt) - 8), { w: 0, fill: 'solid', fc: tc, fillAlpha: 0.5 * pulse.flash, off: false, r: 6 });
          }
          const ly = G.y0 - (up ? hgt + 44 : -hgt - 44) ;
          if (grow > 0.02) S.g({ x, y: ly, scale: 1 + 0.07 * pulse.bump }, () => S.label(0, 0, fmt(val), { font: 'num', size: 54, c: 'ink', a: grow, preserveCase: true }));
          if (o.rowTex) S.math(x, G.base + 52, o.rowTex.replace('#', i + 1), { size: 52 });
        });
      });
      if (o.role) S.label(0, -G.H / 2 - 110, o.role.toUpperCase(), { size: 54 });
      if (o.sym) S.math(-G.w / 2 - 70, (G.y0 - G.H / 2 + G.y0) / 2 - (G.neg ? G.H / 4 : 0), tex(o.c, o.sym), { size: 130, anchor: 'end' });
    },

    plane(S, o, ctx, p) { axesCross(S, plotGeo(o), o, 1); },
  };
  FDRAW.pixels = FDRAW.image;

  // bar geometry (local units): baseline y0; bars grow up (or hang down when the vector has a negative value)
  function barsGeo(o, v) {
    const n = v.length, bw = o.bw || 120, gap = 54, w = n * bw + (n - 1) * gap, H = o.h || 380;
    const neg = v.some((q) => q < 0), mx = o.max || (v.every((q) => q >= 0 && q <= 1) ? 1 : Math.max(1e-6, ...v.map(Math.abs)));
    const y0 = neg ? 0 : H / 2;
    return { n, bw, w, H, neg, y0, base: neg ? H / 2 : H / 2, x: (i) => -w / 2 + bw / 2 + i * (bw + gap), h: (val) => (val / mx) * (neg ? H / 2 : H) };
  }
  // a blank bar grows when its value lands; a bar with a value is full height
  function growOf(ctx, o, i) {
    if (!o.blank) return 1;
    let tf = null;
    for (const f of ctx.les.fills) if (f.id === o.id && f.i === i && (tf == null || f.t < tf)) tf = f.t;
    return tf == null ? 0 : ease(seg(ctx.t, tf - 0.05, tf + 0.6));
  }
  // a function curve sampled inside the plot's ranges (one path per stretch that stays in range)
  function curvePts(f, xr, yr, X, Y) {
    const out = [];
    let cur = [];
    for (let q = 0; q <= 120; q++) {
      const xv = lerp(xr[0], xr[1], q / 120), yv = f(xv);
      if (yv >= yr[0] && yv <= yr[1]) cur.push([X(xv), Y(yv)]);
      else if (cur.length) { out.push(cur); cur = []; }
    }
    if (cur.length > 1) out.push(cur);
    return out.filter((pp) => pp.length > 1);
  }

  // A procedural picture (no files): a small face in ink densities. The marked strip carries the lesson's x,
  // so the picture changes when x does.
  function picture(o, xv) {
    const N = o.n || 12, c0 = (N - 1) / 2, g = [];
    const eyeR = Math.round(N * 0.36), eyes = [Math.round(N * 0.33), Math.round(N * 0.66)], mouthR = Math.round(N * 0.7);
    for (let r = 0; r < N; r++) {
      const row = [];
      for (let c = 0; c < N; c++) {
        const dx = (c - c0) / (N * 0.44), dy = (r - c0) / (N * 0.44), dd = Math.hypot(dx, dy);
        let v = 0.04 + 0.05 * Ink.hash01(`pic${r}:${c}`, 5);
        if (dd < 1) v = 0.14 + 0.2 * cl01((dx + dy + 1.4) / 2.8) + 0.04 * Ink.hash01(`pis${r}:${c}`, 5);   // skin, lit from the top left
        if (dd >= 0.84 && dd < 1.08) v = 0.7 + 0.12 * Ink.hash01(`pio${r}:${c}`, 5);   // outline
        if (r === eyeR && eyes.includes(c)) v = 0.95;
        if (r === eyeR + 1 && eyes.includes(c)) v = 0.45;
        if (r === mouthR && Math.abs(c - c0) <= N * 0.17) v = 0.72;
        if (r === mouthR - 1 && Math.abs(Math.abs(c - c0) - N * 0.22) < 0.6) v = 0.62;
        row.push(v);
      }
      g.push(row);
    }
    if (o.strip) xv.forEach((val, j) => { if (g[o.strip[0]] && o.strip[1] + j < N) g[o.strip[0]][o.strip[1] + j] = val; });
    return g;
  }
  // pixel density -> ink alpha; on night the darkest pixels are lifted a little so the picture does not read heavy
  const picA = (ctx, v) => (ctx.dark ? 0.16 + 0.84 * v : v);
  function morphFrom(ctx, id) {
    const st = ctx.beat.steps.find((s) => s.verb === 'morph' && s.from === id);
    return st && ctx.t >= st.t0 ? cl01((ctx.t - st.t0) / st.dur) : st ? 0 : null;
  }
  function morphInto(ctx, id) {
    const st = ctx.beat.steps.find((s) => s.verb === 'morph' && s.to === id && isPic(ctx.objs[s.from]));
    return st ? cl01((ctx.t - st.t0) / st.dur) : null;
  }

  // which cells are active now: pairs of the dot product, columns against rows when two tensors meet
  function litMap(ctx) {
    const { t, beat, lay } = ctx, out = {};
    for (const st of beat.steps) {
      // the landed result stays lit to the end of the close shot (it is what the settled frame shows)
      if (st.verb === 'addBias' && !st.fast) { const tl = st.t0 + st.dur * FLAND; if (t >= tl) out[lay.z || 'z'] = (i) => (i === st.row ? 0.9 * seg(t, tl, tl + 0.4) : 0); }
      if (t < st.t0 - 0.2 || t > st.t1 + st.hold + 0.2) continue;
      const p = cl01((t - st.t0) / st.dur);
      if (st.verb === 'dotUnroll' && st.fast) {
        const per = st.dur / (st.n + 1.6);
        const j = Math.floor((t - st.t0) / per);
        const k = j < st.n ? bell((t - st.t0 - j * per) / per) : 0;
        if (j < st.n) { out[lay.W] = (i, jj) => (i === st.row && jj === j ? k : 0); out[lay.x] = (i) => (i === j ? k : 0); }
      }
      if (st.verb === 'dotUnroll' && !st.fast) {
        const q = (t - st.t0 - CL.out) / CL.per, j = Math.floor(q);
        if (q > 0 && j < st.n) { const k = bell(q - j); out[lay.x] = (i) => (i === j ? k : 0); }
      }
      if (st.verb === 'addBias') { const k = bell(seg(p, 0.12, 0.5)); out[lay.b] = (i) => (i === st.row ? k : 0); }
      if (st.verb === 'colMix') {
        // column j of W and x_j glow while their term forms
        const T = t - st.t0, j = Math.floor(T / CM.per);
        if (T > 0 && j < st.n) { const k = bell(seg(T / CM.per - j, 0, 0.92)); out[st.A] = (i, jj) => (jj === j ? k : 0); out[st.B] = (i) => (i === j ? k : 0); }
      }
      if (st.verb === 'calc') calcLit(ctx, st, out);
      if (st.verb === 'knob') { const kb = ctx.les.knob(st.knob); out[kb.path[0]] = (i) => (i === kb.path[1] ? 0.85 : 0); }
    }
    return out;
  }
  const bell = (q) => (q <= 0 || q >= 1 ? 0 : Math.sin(Math.PI * Math.min(1, q * 1.25)) ** 0.7);

  // close shot timing: the row turns out (CL.out s), then one pair every CL.per s, then the products drop
  const CL = { out: 1.3, per: 1.25, eff: 1.2, y: 610, pan: 540 };
  function rowOutOf(ctx) {
    const st = ctx.beat.steps.find((s) => s.verb === 'dotUnroll' && !s.fast);
    if (!st || ctx.t < st.t0) return null;
    const D = st.t0 + CL.out + st.n * CL.per;
    const out = ease(seg(ctx.t, st.t0, st.t0 + CL.out - 0.1)), back = ease(seg(ctx.t, D + 0.3, D + 1.1));
    return { id: ctx.lay.W, row: st.row, k: out * (1 - back), out, back, D, st };
  }

  function cellFilled(ctx, o, i, j) {
    if (!o.blank) return 1;
    for (const f of ctx.les.fills) if (f.id === o.id && f.i === i && (f.j == null || j == null || f.j === j) && ctx.t >= f.t) return 1;
    return 0;
  }
  function landPulse(ctx, id, i, j) {
    let k = Infinity;
    for (const f of ctx.les.fills) if (f.id === id && f.i === i && (f.j == null || j == null || f.j === j) && ctx.t >= f.t) k = Math.min(k, ctx.t - f.t);
    if (!(k < 0.7)) return { bump: 0, flash: 0 };
    return { bump: Math.exp(-k * 7) * Math.sin(k * 16) * 1.4, flash: 1 - k / 0.7 };
  }

  // value flying along a subtle dashed arc with ONE crisp moving digit backed by a borderless paper pill
  // `out` (calc flights): the copy shows only once it has cleared its source cell, so the two numbers never stack
  function flyTrail(S, a, b, p, str, c, size, lift, out) {
    if (!a || !b || p <= 0 || p >= 1) return;
    const show = out ? seg(ease(p), 0.06, 0.16) : seg(p, 0, 0.08);
    if (show <= 0.005) return;
    const h = lift || 60;
    const e = ease(p);
    const ptAt = (u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u) - Math.sin(Math.PI * u) * h];
    const arcPts = [];
    for (let i = 0; i <= 16; i++) arcPts.push(ptAt(i / 16));
    S.path(arcPts, { c, w: 2, dash: [6, 5], a: 0.45 * show, wobble: 0, off: false, reg: true });
    const [cx, cy] = ptAt(e);
    const sz = Array.isArray(size) ? lerp(size[0], size[1], e) : size;
    const sTxt = String(str);
    const estW = Math.max(sz * 0.9, sTxt.length * sz * 0.62);
    const estH = sz * 0.94;
    const padX = 10, padY = 4;
    S.poly([
      [cx - estW * 0.5 - padX, cy - estH * 0.5 - padY],
      [cx + estW * 0.5 + padX, cy - estH * 0.5 - padY],
      [cx + estW * 0.5 + padX, cy + estH * 0.5 + padY],
      [cx - estW * 0.5 - padX, cy + estH * 0.5 + padY],
    ], { c: 'paper', fc: 'paper', fill: 'solid', fillAlpha: 0.92, w: 0, sharp: true, wobble: 0, off: false, reg: true, a: show });
    S.label(cx, cy, sTxt, { font: 'num', size: sz, c, a: show, preserveCase: true });
  }
  function cellAt(ctx, id, i, j) {
    const o = ctx.objs[id], p = ctx.pose[id];
    if (!o || !p || p.a < 0.05) return null;
    if (o.kind === 'bars') {
      // the bar's value label (where a value lands)
      const v = L.flat(ctx.V[o.of]), G = barsGeo(o, v), val = v[i] || 0, hgt = G.h(val);
      return [p.x + G.x(i) * p.s, p.y + (G.y0 - (val >= 0 ? hgt + 44 : -hgt - 44)) * p.s];
    }
    if (o.kind !== 'tensor') return null;
    const G = tensorGeo(o, ctx.V[o.of]), [cx, cy] = G.cell(i, j || 0);
    return [p.x + cx * p.s, p.y + cy * p.s];
  }

  // ---------- worked line geometry, stage space (close = big, pull = fast) ----------
  // xs = product slots; sumX = where the sum forms; sum2X / opX / bX = the "sum − b" line; heroX = the result.
  function workGeo(st) {
    const n = Math.max(1, (st && st.n) || 3);
    if (!st || !st.fast) {
      if (n <= 3) return { y: 955, xs: [620, 960, 1300], size: 100, sumX: 960, sum2X: 820, opX: 975, bX: 1110, heroX: 960, hero: 150, fly: 150, zl: 56 };
      const step = Math.min(340, 1120 / (n - 1));
      const xs = Array.from({ length: n }, (_, j) => 960 + (j - (n - 1) / 2) * step);
      const size = Math.max(64, Math.min(100, Math.round(step * 0.28)));
      return { y: 955, xs, size, sumX: 960, sum2X: 820, opX: 975, bX: 1110, heroX: 960, hero: 150, fly: 150, zl: 56 };
    }
    if (n <= 3) return { y: 800, xs: [280, 600, 920], size: 84, fsize: 44, sumX: 600, sum2X: 420, opX: 565, bX: 690, heroX: 560, hero: 130, fly: 64, zl: 0 };
    const step = Math.min(320, 840 / (n - 1));
    const xs = Array.from({ length: n }, (_, j) => 600 + (j - (n - 1) / 2) * step);
    const size = Math.max(56, Math.min(84, Math.round(step * 0.27)));
    const fsize = Math.max(36, Math.min(44, Math.round(step * 0.15)));
    return { y: 800, xs, size, fsize, sumX: 600, sum2X: 420, opX: 565, bX: 690, heroX: 560, hero: 130, fly: 64, zl: 0 };
  }
  const SCREEN_VERBS = { dotUnroll: 1, addBias: 1, calc: 1 };
  const LINGER = { colMix: 1, shapeCheck: 1 };
  // a tile's centre on the stage, plus its on-stage scale
  function cellScr(ctx, id, i, j) {
    const c = cellAt(ctx, id, i, j);
    return c ? [...ctx.toScreen(c), ctx.pose[id].s * ctx.camZ] : null;
  }
  // a signed term in a sum: "+ 0.24" / "− 0.20" (never "+ −0.20")
  const opOf = (v) => (v < 0 && fmt(v) !== fmt(0) ? '−' : '+');
  const absS = (v) => fmt(Math.abs(v));

  // one cell of W's row while it travels (turned by deg, number kept upright)
  function rowCell(S, x, y, w, h, deg, val, size, lit, a) {
    S.g({ x, y, rot: deg, a }, () => {
      tile(S, 0, 0, w, h, 'c4', 'c4', 1);
      if (lit > 0.01) {
        S.rect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8, { w: 0, fill: 'solid', fc: 'c3', fillAlpha: 0.32 * lit, off: false, r: 8 });
        S.rect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8, { c: 'c3', w: 'mark', fill: null, r: 8, a: lit });
      }
      S.g({ rot: -deg }, () => S.label(0, 2, val, { font: 'num', size, c: 'ink', preserveCase: true }));
    });
  }

  const FOVER = {
    // close: row r of W lifts out, turns 90° and stands beside x, so w_rj sits next to x_j. Each pair multiplies in
    // place (× between, the product appears to the right of x and lights). The products drop into a line with
    // signs, the row goes back, the line slides into one sum (handed to addBias).
    // pull (fast): pairs glow in place, products pop on a line under the row, then merge.
    dotUnroll(S, st, p, ctx) {
      const { lay, V, t } = ctx, G = workGeo(st), i = st.row, terms = V._dots[i].terms, n = st.n;
      const later = ctx.beat.steps.find((s) => s.verb === 'addBias' && s.row === i);
      if (later && t >= later.t0) return;
      if (!st.fast) return closeDot(S, st, ctx, G, i, terms, n);
      const per = st.dur / (n + 1.6);
      const xs = G.xs;
      const cT = st.t0 + n * per, cK = seg(t, cT, st.t1), e = ease(cK);
      for (let j = 0; j < n; j++) {
        const q = (t - (st.t0 + j * per)) / per;
        const pop = seg(q, 0.3, 0.5);
        if (pop <= 0) continue;
        const bump = 1 + 0.3 * Math.exp(-Math.max(0, q - 0.3) * 8);
        const X = lerp(xs[j], G.sumX, e), sc = lerp(1, 0.3, e), keep = 1 - seg(cK, 0.3, 0.7);
        const val = j === 0 || cK > 0 ? fmt(terms[j]) : absS(terms[j]);
        S.g({ x: X, y: G.y, scale: bump * sc, a: pop * keep }, () => {
          S.label(0, 0, val, { font: 'num', size: G.size, c: 'ink', preserveCase: true });
          S.math(0, -G.size * 0.82, `${tex('c4', fmt(V[lay.W][i][j]))}\\cdot${tex('c1', fmt(V[lay.x][j][0]))}`, { size: G.fsize, a: 1 - seg(cK, 0, 0.15) });
        });
        if (j > 0 && cK <= 0) S.math((xs[j] + xs[j - 1]) / 2, G.y, opOf(terms[j]), { size: G.size * 0.7, a: pop });
      }
      const sa = seg(cK, 0.5, 0.85);
      if (sa > 0) S.g({ x: G.sumX, y: G.y, scale: 1 + 0.25 * (1 - seg(cK, 0.5, 1)), a: sa }, () => S.label(0, 0, fmt(V._dots[i].sum), { font: 'num', size: G.size * 1.1, c: 'ink', preserveCase: true }));
    },
    // the sum slides left, b flies in from its tile (lit), "sum − b" merges into the result (130-160 px),
    // which flies into its z tile. Nothing of the line stays after the landing.
    addBias(S, st, p, ctx) {
      const { lay, V } = ctx, G = workGeo(st), i = st.row, z = lay.z || 'z';
      const bv = V[lay.b][i][0], zv = V[z][i][0], sv = V._dots[i].sum;
      const mg = ease(seg(p, 0.5, 0.62)), gone = 1 - seg(p, 0.5, 0.6);
      const sx = lerp(lerp(G.sumX, G.sum2X, ease(seg(p, 0, 0.25))), G.heroX, mg);
      if (gone > 0.01) S.g({ x: sx, y: G.y, scale: lerp(1, 0.4, mg), a: gone }, () => S.label(0, 0, fmt(sv), { font: 'num', size: G.size * 1.1, c: 'ink', preserveCase: true }));
      const bf = seg(p, 0.26, 0.44);
      const bc0 = cellScr(ctx, lay.b, i, 0), bG = tensorGeo(ctx.objs[lay.b], V[lay.b]);
      const bStart = bc0 && [bc0[0] + (bG.bx + 70) * bc0[2], bc0[1]];   // just right of b's bracket, level with b_i
      flyTrail(S, bStart, [G.bX, G.y], bf, fmt(bv), 'c2', G.size, 40);
      if (bf >= 1 && gone > 0.01) {
        S.math(lerp(G.opX, G.heroX, mg), G.y, opOf(bv), { size: G.size * 0.7, a: 1 - seg(p, 0.5, 0.55) });
        S.g({ x: lerp(G.bX, G.heroX, mg), y: G.y, scale: lerp(1, 0.4, mg), a: gone }, () => S.label(0, 0, absS(bv), { font: 'num', size: G.size, c: 'c2', preserveCase: true }));
      }
      const ra = seg(p, 0.56, 0.64), fly = seg(p, 0.72, FLAND);
      if (ra > 0 && fly <= 0) {
        S.g({ x: G.heroX, y: G.y, scale: 1 + 0.3 * Math.exp(-(p - 0.56) * 30), a: ra }, () => S.num(0, 0, zv, { dec: 2, size: G.hero, c: 'c3' }));
        if (G.zl) S.math(G.heroX, G.y - G.hero * 0.78, tex('ink', `z_{${i + 1}}`), { size: G.zl, a: ra });
      }
      const zc = cellScr(ctx, z, i, 0);
      flyTrail(S, [G.heroX, G.y], zc, fly, fmt(zv), 'c3', [G.hero, zc ? NUMS.col * zc[2] : G.fly], G.zl ? 120 : -140);   // dips under b, rises into z_i
    },
    activate(S, st, p, ctx) {
      if (st.row === 'plane') return foldPlane(S, st, p, ctx);
      const { lay, V } = ctx, i = st.row, z = lay.z || 'z', h = lay.h || 'h';
      const reqPlotId = st.opt && st.opt.plot;
      const plotId = reqPlotId
        ? (ctx.pose[reqPlotId] && ctx.objs[reqPlotId] ? reqPlotId : null)
        : (ctx.pose.relu && ctx.objs.relu ? 'relu' : null);
      if (!plotId) return;
      const pz = ctx.pose[plotId];
      const o = ctx.objs[plotId];
      const g = plotGeo(o);
      const X = (xv) => pz.x + pz.s * g.px(Math.max(g.xr[0], Math.min(g.xr[1], xv))), Y = (yv) => pz.y + pz.s * g.py(Math.max(g.yr[0], Math.min(g.yr[1], yv)));
      const zv = V[z][i][0], hv = V[h][i][0], big = pz.s > 1;
      const fs = big ? 64 : 48;
      flyTrail(S, cellAt(ctx, z, i, 0), [X(zv), Y(0) + (big ? 70 : 50)], seg(p, 0, 0.22), fmt(zv), 'ink', fs, 110);
      if (p < 0.22) return;
      S.label(X(zv), Y(0) + (big ? 70 : 50), fmt(zv), { font: 'num', size: fs, c: 'ink', preserveCase: true });
      const r = ease(seg(p, 0.25, 0.5));
      const yy = lerp(0, hv, r);
      if (zv > 0) S.line(X(zv), Y(0), X(zv), Y(yy), { c: 'mute', w: 'guide', dash: true });
      else S.line(X(g.xr[0]), Y(0), X(0), Y(0), { c: 'c2', w: 22, a: 0.5 * seg(p, 0.25, 0.4) });
      S.circle(X(zv), Y(yy), 34, { c: 'c3', w: 'guide', fill: null });
      S.dot(X(zv), Y(yy), big ? 20 : 15, { c: 'c3', fill: 'solid' });
      const r2 = ease(seg(p, 0.52, 0.7));
      if (r2 > 0 && hv > 0) S.line(X(zv), Y(hv), lerp(X(zv), X(0), r2), Y(hv), { c: 'c3', w: 'mark', dash: true });
      const hx = X(0) - 30, hy = Y(hv) - (hv > 0 ? 0 : (big ? 60 : 50));
      const hCell = cellAt(ctx, h, i, 0);
      if (r2 > 0 && (!hCell || seg(p, 0.8, 0.97) <= 0)) S.g({ a: r2 }, () => S.num(hx, hy, hv, { dec: 2, size: big ? 120 : 80, c: 'c3', anchor: 'end' }));
      flyTrail(S, [hx - 80, hy], cellAt(ctx, h, i, 0), seg(p, 0.8, 0.97), fmt(hv), 'c3', 72, 90);
    },
    morph(S, st, p, ctx) {
      const from = ctx.objs[st.from], to = ctx.objs[st.to];
      if (isPic(from) && to.kind === 'tensor') return standUp(S, st, p, ctx, from, to);
      if (to.kind === 'plane') {
        const v = L.flat(ctx.V[from.of]), m = plotMap(ctx, st.to);
        if (!m) return;
        const { X, Y } = m;
        flyTrail(S, cellAt(ctx, st.from, 0, 0), [X(v[0]), Y(0) + 50], seg(p, 0.1, 0.35), fmt(v[0]), 'ink', 60, 80);
        flyTrail(S, cellAt(ctx, st.from, 1, 0), [X(0) - 70, Y(v[1])], seg(p, 0.3, 0.55), fmt(v[1]), 'ink', 60, 80);
        if (ctx.beat.steps.some((s) => s.verb === 'activate' && s.row === 'plane' && ctx.t >= s.t0)) return;
        const r = ease(seg(p, 0.55, 0.95));
        if (p >= 0.35) S.label(X(v[0]), Y(0) + (v[1] < 0 ? -44 : 50), fmt(v[0]), { font: 'num', size: 48, preserveCase: true });
        if (p >= 0.55) S.label(X(0) + 28, Y(v[1]), fmt(v[1]), { font: 'num', size: 48, anchor: 'start', preserveCase: true });
        if (r > 0) {
          S.line(X(v[0]), Y(0), X(v[0]), Y(v[1]), { c: 'mute', w: 'guide', dash: true, draw: r });
          S.line(X(0), Y(v[1]), X(v[0]), Y(v[1]), { c: 'mute', w: 'guide', dash: true, draw: r });
          S.arrow(X(0), Y(0), X(lerp(0, v[0], r)), Y(lerp(0, v[1], r)), { c: 'ink', w: 'hero' });
          S.circle(X(v[0]), Y(v[1]), 30, { c: 'c3', w: 'guide', fill: null, a: r });
        }
      }
    },
    // COLUMN PICTURE (meet): W x = x_1 w_1 + x_2 w_2 + ... Column j of W (lit with x_j) is copied down into a term
    // slot; x_j flies in front of it and scales it (the numbers turn into the products, the scalar is absorbed);
    // then the terms add row by row into W x. No lines: only the lit cells, the moving numbers and soft glows.
    colMix(S, st, p, ctx) {
      const { V, t } = ctx, G = colGeo(ctx, st), n = G.n, m = G.m, T = t - st.t0;
      const oA = ctx.objs[st.A], oB = ctx.objs[st.B], Wv = V[oA.of], xv = L.flat(V[oB.of]), dots = L.matvec(Wv, V[oB.of]).rows;
      const terms = (i, j) => dots[i].terms[j], cA = oA.c || 'c4', cB = oB.c || 'c1';
      const colSym = oA.colSym || String(oA.sym || st.A).toLowerCase();
      const Wp = ctx.pose[st.A], sW = Wp ? Wp.s : 0.74;
      for (let j = 0; j < n; j++) {
        const q = (T - j * CM.per) / CM.per;
        if (q <= 0.06) continue;
        const fl = ease(seg(q, 0.06, 0.4)), sf = seg(q, 0.36, 0.6), mu = seg(q, 0.64, 0.84), cx = G.xs[j];
        for (let i = 0; i < m; i++) {
          const src = q < 0.45 ? cellAt(ctx, st.A, i, j) : null;
          const x0 = src ? src[0] : cx, y0 = src ? src[1] : G.ry(i);
          const X = lerp(x0, cx, fl), Y = lerp(y0, G.ry(i), fl) + 50 * Math.sin(Math.PI * fl);
          const tw = lerp(TILE.mat * sW, G.tw, fl), th = lerp(TILE.h * sW, G.th, fl), size = lerp(NUMS.k * NUMS.mat * sW, G.num, fl);
          tile(S, X, Y, tw, th, cA, cA === 'ink' ? 'c3' : cA, 1);
          const fk = bell(mu);   // the multiply flash, in x's colour
          if (fk > 0.01) S.rect(X - tw / 2 + 6, Y - th / 2 + 6, tw - 12, th - 12, { w: 0, fill: 'solid', fc: cB === 'ink' ? 'c3' : cB, fillAlpha: 0.3 * fk, off: false, r: 8 });
          const oldA = 1 - seg(mu, 0.3, 0.55), newA = seg(mu, 0.45, 0.7);
          if (oldA > 0.01) S.label(X, Y + 2, fmt(Wv[i][j]), { font: 'num', size, c: 'ink', a: oldA, preserveCase: true });
          if (newA > 0.01) S.g({ x: X, y: Y + 2, scale: 1 + 0.18 * bell(seg(mu, 0.45, 1)) }, () => S.label(0, 0, fmt(terms(i, j)), { font: 'num', size: G.num, c: 'ink', a: newA, preserveCase: true }));
        }
        if (fl > 0.8) colBrackets(S, cx, G, cA, seg(fl, 0.8, 1));
        // x_j: flies from its cell to the left of the copied column, then is absorbed into it
        const slot = [cx - G.tw / 2 - 74, CM.y];
        if (sf > 0 && sf < 1) flyTrail(S, cellAt(ctx, st.B, j, 0), slot, sf, fmt(xv[j]), cB, G.num + 6, -70);
        if (sf >= 1 && mu < 1) {
          const k = ease(seg(mu, 0.35, 0.75));
          S.g({ x: lerp(slot[0], cx, k), y: CM.y, scale: lerp(1, 0.8, k), a: 1 - seg(mu, 0.35, 0.62) }, () =>
            S.label(0, 0, fmt(xv[j]), { font: 'num', size: G.num + 6, c: cB, preserveCase: true }));
        }
        const la = seg(q, 0.8, 1);
        if (la > 0.01) S.math(cx, G.top - 46, `${tex(cB, `${oB.sym || st.B}_{${j + 1}}`)}${tex(cA, `\\mathbf{${colSym}}_{${j + 1}}`)}`, { size: 46, a: la });
        if (j > 0) S.math((G.xs[j - 1] + cx) / 2, CM.y, '+', { size: 66, a: seg(q, 0.86, 1) });
      }
      // the terms add up, row by row, into W x
      const qs = (T - n * CM.per) / CM.sum;
      if (qs <= 0) return;
      const rx = G.xs[n];
      S.math((G.xs[n - 1] + rx) / 2, CM.y, '=', { size: 66, a: seg(qs, 0, 0.12) });
      colBrackets(S, rx, G, 'ink', seg(qs, 0, 0.15));
      S.math(rx, G.top - 46, `${tex(cA, oA.sym || st.A)}${tex(cB, oB.sym || st.B)}`, { size: 50, a: seg(qs, 0.05, 0.2) });
      const per = 0.72 / m;
      for (let i = 0; i < m; i++) {
        const r0 = 0.14 + i * per, k = bell(seg(qs, r0, r0 + per * 1.25)), land = seg(qs, r0 + per * 0.55, r0 + per * 0.8);
        tile(S, rx, G.ry(i), G.tw, G.th, 'ink', 'c3', seg(qs, 0, 0.15));
        // the row of the terms that is being added lights in the answer colour
        if (k > 0.01) for (let j = 0; j <= n; j++) S.rect(G.xs[j] - G.tw / 2 + 6, G.ry(i) - G.th / 2 + 6, G.tw - 12, G.th - 12, { w: 0, fill: 'solid', fc: 'c3', fillAlpha: 0.26 * k, off: false, r: 8 });
        if (land > 0) S.g({ x: rx, y: G.ry(i) + 2, scale: 1 + 0.25 * Math.exp(-(qs - r0 - per * 0.55) * 18) }, () =>
          S.label(0, 0, fmt(dots[i].sum), { font: 'num', size: G.num, c: 'ink', a: land, preserveCase: true }));
      }
    },
    // SHAPE CHECK by light: the inner sizes (cols of W, rows of x) light together and hold (they must match); then
    // the outer sizes light and, at the same moment, W x's own shape appears under it lit the same way (2×1).
    // The digits themselves are lit in the objects' chips (chipGlowOf); this draws the new chip.
    shapeCheck(S, st, p, ctx) {
      const { V } = ctx, G = colGeo(ctx, st), k = SC(p);
      if (k.res <= 0.01) return;
      const A = V[ctx.objs[st.A].of], B = V[ctx.objs[st.B].of], cm = ctx.beat.steps.some((q) => q.verb === 'colMix');
      shapeChip(S, cm ? G.xs[G.n] : 960, cm ? G.top + G.m * G.th + 56 : 820, A.length, B[0].length, 52, k.res, { r: k.outer, c: k.outer });
    },
    knob() {},
    think() {},
    wait() {},
  };

  // the close shot's dot product, in stage space
  function closeDot(S, st, ctx, G, i, terms, n) {
    const { lay, V, t } = ctx, ro = ctx.rowOut;
    const idx = Array.from({ length: n }, (_, j) => j);
    const xc = idx.map((j) => cellScr(ctx, lay.x, j, 0)), wc = idx.map((j) => cellScr(ctx, lay.W, i, j));
    if (!xc.length || xc.some((c) => !c) || wc.some((c) => !c)) return;
    const sx = xc[0][2], sw = wc[0][2];
    const xw = TILE.col * sx, ww = TILE.mat * sw, wh = TILE.h * sw, pitchX = TILE.h * sx;
    const colX = xc[0][0] - xw - 200, mulX = xc[0][0] - xw / 2 - 100, eqX = xc[0][0] + xw / 2 + 18 * sx + 80, prodX = eqX + 240;
    const D = ro ? ro.D : st.t0 + CL.out + n * CL.per;
    const drop = ease(seg(t, D, D + 0.8)), cK = seg(t, D + 0.95, st.t1), e = ease(cK);
    // the travelling row: from its place in W, turned 90°, to a column beside x
    // out: the row lifts and turns (ro.out); back: it fades in place while W's row comes back (no flight across x)
    if (ro && ro.out > 0.005 && ro.back < 0.995) {
      const r = ro.out, deg = 90 * r, ga = 1 - ro.back;
      const cs = [wc.reduce((a, c) => a + c[0], 0) / n, wc.reduce((a, c) => a + c[1], 0) / n], cd = [colX, xc.reduce((a, c) => a + c[1], 0) / n];
      const C = [lerp(cs[0], cd[0], r), lerp(cs[1], cd[1], r) - 70 * Math.sin(Math.PI * r)];
      for (let j = 0; j < n; j++) {
        const m = (j - (n - 1) / 2) * lerp(ww, pitchX, r), rad = (deg * Math.PI) / 180;
        const q = (t - st.t0 - CL.out) / CL.per - j, lit = q > 0 && q < 1 ? bell(q) : 0;
        rowCell(S, C[0] + m * Math.cos(rad), C[1] + m * Math.sin(rad), lerp(ww, pitchX, r), lerp(wh, xw, r), deg, fmt(V[lay.W][i][j]), NUMS.k * lerp(NUMS.mat * sw, NUMS.col * sx, r), lit, ga);
      }
      if (r > 0.9) S.math(colX, xc[0][1] - pitchX / 2 - 14 - 72 * sx, tex('c4', `w_{${i + 1}}`), { size: LAB.zoom.symTop * sx, a: seg(r, 0.9, 1) * ga });
    }
    // pairs: × between, the product to the right of x, lit while its pair is lit
    const pa = 1 - seg(t, D, D + 0.4);
    for (let j = 0; j < n; j++) {
      const q = (t - st.t0 - CL.out) / CL.per - j;
      if (q <= 0.1) continue;
      const y = xc[j][1], lit = q < 1 ? bell(q) : 0;
      if (pa > 0.01) S.label(mulX, y, '×', { size: 64 * sx, c: 'ink', a: seg(q, 0.1, 0.3) * pa });
      const pop = seg(q, 0.4, 0.6);
      if (pop <= 0) continue;
      if (pa > 0.01) S.label(eqX, y, '=', { size: 64 * sx, c: 'ink', a: pop * pa });
      // the product: to the right of x, then it drops into the line under the stage
      const X0 = prodX, Y0 = y, X1 = G.xs[j], Y1 = G.y;
      const X = lerp(lerp(X0, X1, drop), G.sumX, e), Y = lerp(Y0, Y1, drop), sc = lerp(1, 0.3, e), keep = 1 - seg(cK, 0.3, 0.7);
      const bump = 1 + 0.3 * Math.exp(-Math.max(0, q - 0.4) * 8);
      const val = drop > 0.5 && j > 0 && cK <= 0 ? absS(terms[j]) : fmt(terms[j]);
      S.g({ x: X, y: Y, scale: bump * sc, a: pop * keep }, () => {
        const lw = 230, lh = 104, la = (drop < 0.5 ? Math.max(lit, 0.35) : 0) * pop;
        if (la > 0.01) S.rect(-lw / 2, -lh / 2, lw, lh, { w: 0, fill: 'solid', fc: 'c3', fillAlpha: 0.3 * la, off: false, r: 10 });
        S.label(0, 0, val, { font: 'num', size: G.size, c: 'ink', preserveCase: true });
      });
      if (j > 0 && drop > 0.6 && cK <= 0) S.math((G.xs[j] + G.xs[j - 1]) / 2, G.y, opOf(terms[j]), { size: G.size * 0.7, a: seg(drop, 0.6, 1) });
    }
    const sa = seg(cK, 0.5, 0.85);
    if (sa > 0) S.g({ x: G.sumX, y: G.y, scale: 1 + 0.25 * (1 - seg(cK, 0.5, 1)), a: sa }, () => S.label(0, 0, fmt(V._dots[i].sum), { font: 'num', size: G.size * 1.1, c: 'ink', preserveCase: true }));
  }

  // the marked strip of the picture: values appear under the 3 pixels, then the strip lifts, turns 90° and stands
  // up as the tensor's column; the pixel tones fade into plain cells at the hand-off
  function standUp(S, st, p, ctx, from, to) {
    const pz = ctx.pose[from.id];
    if (!pz) return;
    const v = L.flat(ctx.V[from.of]), n = v.length, N = from.n || 12, cs = IMG.cell, [sr, sc] = from.strip || [0, 0];
    const src = v.map((_, j) => [pz.x + pz.s * ((sc + j + 0.5) * cs - (N * cs) / 2), pz.y + pz.s * ((sr + 0.5) * cs - (N * cs) / 2)]);
    const dst = v.map((_, j) => cellAt(ctx, to.id, j, 0));
    const pt = ctx.pose[to.id];
    if (!dst[0] || !pt) return;
    const s0 = cs * pz.s, dw = TILE.col * pt.s, dh = TILE.h * pt.s;
    const va = seg(p, 0, 0.18), r = ease(seg(p, 0.28, 0.8)), deg = 90 * r, rad = (deg * Math.PI) / 180;
    if (p >= 0.93) return;
    const C0 = [src.reduce((a, c) => a + c[0], 0) / n, src[0][1]], C1 = [dst[0][0], dst.reduce((a, c) => a + c[1], 0) / n];
    const C = [lerp(C0[0], C1[0], r), lerp(C0[1], C1[1], r) - 80 * Math.sin(Math.PI * r)];
    for (let j = 0; j < n; j++) {
      const m = (j - (n - 1) / 2) * lerp(s0, dh, r);
      const x = C[0] + m * Math.cos(rad), y = C[1] + m * Math.sin(rad), w = lerp(s0, dh, r), h = lerp(s0, dw, r);
      if (p > 0.28) S.g({ x, y, rot: deg }, () => {
        S.poly([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], { c: 'ink', fc: 'ink', fill: 'solid', w: 0, off: false, wobble: 0, sharp: true, fillAlpha: picA(ctx, v[j]) * (1 - seg(p, 0.7, 0.86)) });
        S.rect(-w / 2, -h / 2, w, h, { c: 'c1', w: 'mark', fill: null, a: 1 - seg(p, 0.85, 0.93) });
      });
      // the value: under its pixel first, then into the middle of its cell
      const na = r < 0.5 ? va * (1 - seg(p, 0.24, 0.32)) : seg(p, 0.72, 0.84);
      if (na > 0.01) S.label(x, r < 0.5 ? y + s0 / 2 + 70 : y, fmt(v[j]), { font: 'num', size: r < 0.5 ? 96 : NUMS.col * pt.s, c: 'ink', a: na, preserveCase: true });
    }
  }

  // + and = between the objects of the pull line (in the gap between a bracket and the next symbol)
  function drawOps(S, ctx, a) {
    const lay = ctx.lay, ids = [lay.W, lay.x, lay.b, lay.z || 'z'];
    const edge = (id, sideR) => { const o = ctx.objs[id], p = ctx.pose[id], bx = tensorBox(o, ctx.V[o.of], p.mode, p); return sideR ? p.x + (tensorGeo(o, ctx.V[o.of]).bx) * p.s : p.x - bx.l * p.s; };
    const y = ctx.pose[lay.W].y;
    [['+', 1, 2], ['=', 2, 3]].forEach(([op, i1, i2]) => {
      if (!ctx.pose[ids[i1]] || !ctx.pose[ids[i2]]) return;
      S.math((edge(ids[i1], true) + edge(ids[i2], false)) / 2, y, op, { size: 84, a });
    });
  }

  // ---------- world level: the architecture, drawn like the kit's blocks figure ----------
  // NAME above each block (one baseline), size below (one baseline), plain felt arrows, no card backgrounds.
  const AW = { image: 300, net: 380, hinge: 250, vector: 140, curve: 260, bars: 250, sum: 170 }, AGAP = 150, AY = 540, AH = 300;
  function archGeo(o) {
    const ws = o.blocks.map((b) => AW[b.icon] || 260), span = ws.reduce((a, b) => a + b, 0) + AGAP * (ws.length - 1);
    const cx = [];
    let x = 960 - span / 2;
    ws.forEach((w) => { cx.push(x + w / 2); x += w + AGAP; });
    return { n: ws.length, ws, cx, span };
  }
  // The camera between the architecture and one block. dive: from the wide view into block k until its inside fills
  // the screen; rise: the reverse. World transform = translate(tx - Z*cx, ty - Z*AY) scale(Z); the inner layer
  // follows it at scale k = Z / Ze, so the block's inside grows out of (or sinks back into) the block itself.
  function diveCam(ctx) {
    const { beat, t } = ctx, sh = beat.shot;
    if (sh.kind !== 'dive' && sh.kind !== 'rise') return null;
    const id = sh.arch, o = ctx.objs[id];
    if (!o || o.kind !== 'arch') return null;
    const G = archGeo(o), k = Math.max(0, o.blocks.findIndex((b) => b.id === sh.block)), blk = o.blocks[k];
    const inner = blk && blk.inner && !Array.isArray(blk.inner) ? ctx.objs[blk.inner] : null;
    const pic = isPic(inner), Ze = pic ? IMG.cell / IMG.arch : 3.2;
    const p = seg(t, beat.mv0, beat.mv1), e = sh.kind === 'dive' ? ease(seg(p, 0, 0.9)) : 1 - ease(seg(p, 0.05, 0.95));
    const Z = Math.exp(lerp(0, Math.log(Ze), e)), cx = G.cx[k];
    return { o, G, k, blk, pic, Ze, p, e, Z, cx, tx: lerp(cx, 960, e), ty: lerp(AY, 455, e), kz: Z / Ze, rise: sh.kind === 'rise' };
  }
  function drawWorld(S, ctx) {
    const { t, beat, prevBeat } = ctx;
    const id = Object.keys(ctx.objs).find((k) => ctx.objs[k].kind === 'arch');
    if (!id) return;
    const o = ctx.objs[id], G = archGeo(o);
    let draw = 1;
    const wideBeat = beat.level === 'world' ? beat : null;
    if (wideBeat && beat.shot.kind !== 'rise' && !(prevBeat && prevBeat.level === 'world')) draw = ease(seg(t, beat.mv0, beat.mv0 + 1.0));
    const dc = diveCam(ctx);
    if (dc && !dc.rise) {
      // the camera flies into the block until its inside is exactly the hero of the next shot
      const a = 1 - seg(dc.p, dc.pic ? 0.8 : 0.62, dc.pic ? 0.97 : 0.9);
      S.transition('dive');
      if (a <= 0.01) return;
      S.g({ x: dc.tx - dc.Z * dc.cx, y: dc.ty - dc.Z * AY, scale: dc.Z, a }, () => archDraw(S, o, ctx, G, 1, false, dc.k, 1 - seg(dc.p, 0.1, 0.5), 1 - seg(dc.p, 0.02, 0.25)));
      return;
    }
    if (dc && dc.rise) {
      // back out: the block fills in around its shrinking inside, then the rest of the net comes back
      if (dc.p < 1) S.transition('rise');
      const sc = 1 + F.creep * seg(t, beat.mv1, beat.t1);
      S.g({ x: 960 * (1 - sc), y: AY * (1 - sc), scale: sc }, () => S.g({ x: dc.tx - dc.Z * dc.cx, y: dc.ty - dc.Z * AY, scale: dc.Z, a: seg(dc.p, 0.08, 0.4) }, () => {
        archDraw(S, o, ctx, G, 1, dc.p >= 1, dc.k, seg(dc.p, 0.35, 0.85), seg(dc.p, 0.55, 0.95), passGlow(ctx, dc));
        const st = beat.steps.find((x) => x.verb === 'pass');
        if (st && t >= st.t0) drawPass(S, ctx, o, G, dc.k, cl01((t - st.t0) / st.dur));
      }));
      return;
    }
    if (prevBeat && prevBeat.level === 'world' && beat.level !== 'world') return;
    const sc = 1 + F.creep * seg(t, beat.mv1, beat.t1);
    S.g({ x: 960 * (1 - sc), y: AY * (1 - sc), scale: sc }, () => archDraw(S, o, ctx, G, draw, true, -1, 1));
  }
  // after a rise: the block's output rides the arrow into the next block, which lights softly as it arrives
  function passGlow(ctx, dc) {
    const st = ctx.beat.steps.find((x) => x.verb === 'pass');
    if (!st || ctx.t < st.t0) return null;
    const p = cl01((ctx.t - st.t0) / st.dur);
    return { k: dc.k + 1, a: seg(p, 0.55, 0.9) };
  }
  function drawPass(S, ctx, o, G, k, p) {
    const blk = o.blocks[k], next = o.blocks[k + 1];
    if (!next) return;
    const id = blk.out, ob = ctx.objs[id];
    if (!ob || (ob.kind !== 'tensor' && ob.kind !== 'bars')) return;
    const v = L.flat(ctx.V[ob.of]), n = v.length, tw = 108, th = 58, c = ob.c && ob.c !== 'ink' ? ob.c : 'c3', bc = ob.c && ob.c !== 'ink' ? ob.c : 'ink';
    // a lane under the diagram: the value drops out of block k, slides under the arrow, rises into block k+1
    const lane = AY + AH / 2 + 200, drop = ease(seg(p, 0, 0.24)), slide = ease(seg(p, 0.2, 0.74)), rise = ease(seg(p, 0.72, 0.98));
    const X = lerp(G.cx[k], G.cx[k + 1], slide), Y = rise > 0 ? lerp(lane, AY + 40, rise) : lerp(AY + 60, lane, drop);
    const a = seg(p, 0, 0.14) * (1 - seg(p, 0.8, 0.98)), sc = lerp(0.6, 1, drop) * lerp(1, 0.6, rise);
    if (a <= 0.01) return;
    S.g({ x: X, y: Y, scale: sc, a }, () => {
      const by = (n * th) / 2 + 6, bx = tw / 2 + 10;
      S.plotBox(-bx - 6, -by - 6, 2 * bx + 12, 2 * by + 12, { seed: 31 + k });
      for (let i = 0; i < n; i++) {
        const y = (i - (n - 1) / 2) * th;
        tile(S, 0, y, tw, th, bc, c, 1);
        S.label(0, y + 1, fmt(v[i]), { font: 'num', size: 36, c: 'ink', preserveCase: true });
      }
      const br = { c: bc, w: 5 };
      S.line(-bx + 16, -by, -bx, -by, br); S.line(-bx, -by, -bx, by, br); S.line(-bx, by, -bx + 16, by, br);
      S.line(bx - 16, -by, bx, -by, br); S.line(bx, -by, bx, by, br); S.line(bx, by, bx - 16, by, br);
      S.math(0, -by - 46, tex(ob.c, ob.sym || id), { size: 56, a: 1 - seg(rise, 0, 0.3) });
    });
  }
  function archDraw(S, o, ctx, G, dr, flow, keepK, othersA, labA = 1, glow = null) {
    const nameY = AY - AH / 2 - 74, dimY = AY + AH / 2 + 70;
    o.blocks.forEach((b, k) => {
      const cx = G.cx[k], w = G.ws[k], d = cl01(dr * 1.4 - k * 0.12);
      if (d <= 0) return;
      const a = keepK < 0 || keepK === k ? 1 : othersA;
      if (a <= 0.01) return;
      // the block the data is about to enter: a soft glow behind it (the same light as a focused object)
      if (glow && glow.k === k && glow.a > 0.01) {
        softGlow(S, { x: cx - w / 2 - 24, y: AY - AH / 2 - 24, w: w + 48, h: AH + 48, r: 28 }, 'c3', glow.a, ctx.dark ? FOCUS.night : FOCUS.day);
      }
      S.g({ a }, () => {
        (ABLOCK[b.icon] || (() => {}))(S, cx, AY, w, ctx, b, d);
        S.label(cx, nameY, b.label, { size: 64, a: seg(d, 0.4, 1) * labA });
        const dim = ABLOCK.dims(ctx, b);
        if (dim) S.math(cx, dimY, dim, { size: 56, a: seg(d, 0.5, 1) * labA });
        if (k < G.n - 1) {
          const ax0 = cx + w / 2 + 34, ax1 = G.cx[k + 1] - G.ws[k + 1] / 2 - 34;
          S.arrow(ax0, AY, ax1, AY, { c: 'ink', w: 'mark', draw: seg(d, 0.6, 1) });
          // data keeps flowing: a small dot rides every arrow
          if (flow && dr >= 1) { const q = (ctx.t * 0.5 + k * 0.23) % 1; S.dot(lerp(ax0 + 6, ax1 - 26, q), AY, 8, { c: 'c3', fill: 'solid', a: Math.sin(Math.PI * q) }); }
        }
      });
    });
  }
  function resolveNetBlockData(ctx, b) {
    const V = (ctx && ctx.V) || {};
    const lay = (ctx && ctx.lay) || {};
    const objs = (ctx && ctx.objs) || {};
    const ops = (ctx && ctx.les && Array.isArray(ctx.les.ops)) ? ctx.les.ops : [];
    const isMat2D = (a) => Array.isArray(a) && a.length > 0 && Array.isArray(a[0]) && a[0].length > 0;
    const dataKeyOf = (ref) => (ref && objs[ref] && objs[ref].of ? objs[ref].of : ref);

    const innerIds = b && b.inner ? (Array.isArray(b.inner) ? b.inner : [b.inner]) : [];
    const innerDataKeys = new Set(innerIds.map(dataKeyOf).filter(Boolean));
    const inKey = b && b.in ? dataKeyOf(b.in) : null;
    const outKey = b && b.out ? dataKeyOf(b.out) : null;
    const matvecs = ops.filter((op) => op && op.fn === 'matvec' && isMat2D(V[op.W]));

    const pickOp = (cands) => {
      if (!cands.length) return null;
      return cands.find((op) => inKey && outKey && op.x === inKey && op.out === outKey)
        || cands.find((op) => outKey && op.out === outKey)
        || cands.find((op) => inKey && op.x === inKey)
        || cands[0];
    };

    let W = null;
    let matchedOp = null;

    if (b && b.w && isMat2D(V[b.w])) {
      W = V[b.w];
      matchedOp = pickOp(matvecs.filter((op) => op.W === b.w));
    }
    if (!W && innerDataKeys.size > 0) {
      const innerMv = pickOp(matvecs.filter((op) => innerDataKeys.has(op.W)));
      if (innerMv) { W = V[innerMv.W]; matchedOp = innerMv; }
    }
    if (!W && (inKey || outKey)) {
      const ioMv = (inKey && outKey && matvecs.find((op) => op.x === inKey && op.out === outKey))
        || (outKey && matvecs.find((op) => op.out === outKey))
        || (inKey && matvecs.find((op) => op.x === inKey))
        || null;
      if (ioMv) { W = V[ioMv.W]; matchedOp = ioMv; }
    }
    if (!W && innerIds.length > 0) {
      const findInnerMat = (pred) => {
        for (const id of innerIds) {
          const o = objs[id];
          const k = dataKeyOf(id);
          const cand = k ? V[k] : null;
          if (!isMat2D(cand)) continue;
          if (pred(o, k, cand)) return cand;
        }
        return null;
      };
      W = findInnerMat((o) => o && (o.role === 'w' || o.role === 'weights'))
        || findInnerMat((o, k, cand) => k !== inKey && k !== outKey && o?.role !== 'b' && o?.role !== 'bias' && cand[0].length > 1)
        || findInnerMat((o, k) => k !== inKey && k !== outKey && o?.role !== 'b' && o?.role !== 'bias');
    }
    if (!W && b && b.of && isMat2D(V[b.of])) W = V[b.of];
    if (!W && lay.W && isMat2D(V[lay.W])) {
      W = V[lay.W];
      matchedOp = pickOp(matvecs.filter((op) => op.W === lay.W));
    }
    if (!W && matvecs.length > 0) {
      matchedOp = matvecs[0];
      W = V[matchedOp.W];
    }

    let synthetic = false;
    if (!isMat2D(W)) {
      W = [[0.8, -0.5, 0.6], [-0.4, 0.9, 0.3]];
      synthetic = true;
    }
    const nI = W[0].length;
    const xvCandidates = [
      inKey && V[inKey],
      matchedOp && matchedOp.x && V[matchedOp.x],
      !matchedOp && lay.x && V[lay.x],
      !matchedOp && matvecs[0] && matvecs[0].x && V[matvecs[0].x],
    ];
    let xv = null;
    for (const cand of xvCandidates) {
      if (!cand) continue;
      const flatCand = L.flat(cand);
      if (flatCand.length === nI) { xv = flatCand; break; }
      if (!xv && flatCand.length) xv = flatCand;
    }
    if (!xv || !xv.length) xv = Array.from({ length: nI }, () => 0.5);
    return { W, xv, synthetic };
  }

  const ABLOCK = {
    dims(ctx, b) {
      if (b.icon === 'image') { const io = ctx.objs[b.inner] || {}; const N = io.n || 12; return `${N}{\\times}${N}`; }
      if (b.icon === 'net') {
        const info = resolveNetBlockData(ctx, b);
        return !info.synthetic ? `${tex('c1', info.W[0].length)}\\to${tex('c4', info.W.length)}` : '';
      }
      if (b.icon === 'vector' || b.icon === 'bars') return shapeTex(ctx.V[b.of || ctx.lay.h || 'h']);
      return '';
    },
    // any function from lmath.act on small axes (the block's own fn, else its inner plot's)
    curve(S, cx, cy, w, ctx, b, d) {
      const io = (ctx.objs && ctx.objs[b.inner]) || {}, fn = b.fn || io.fn || 'relu';
      // cold-test guard: degenerate / missing ranges fall back to the defaults; an unknown fn falls back to relu
      const okR = (r) => Array.isArray(r) && r.length === 2 && Number.isFinite(r[0]) && Number.isFinite(r[1]) && Math.abs(r[1] - r[0]) >= 1e-6;
      const xr = okR(io.xr) ? io.xr : [-1.2, 1.2], yr = okR(io.yr) ? io.yr : [-0.3, 1.2];
      const f = (L.act && L.act[fn]) || (L.act && L.act.relu);
      if (!(w > 24) || typeof f !== 'function') return;
      const s = w / 2 - 10, X = (xv) => cx - s + ((xv - xr[0]) / (xr[1] - xr[0])) * 2 * s, Y = (yv) => cy + s * 0.75 - ((yv - yr[0]) / (yr[1] - yr[0])) * 1.75 * s;
      const y0 = Math.max(cy - s, Math.min(cy + s * 0.75, Y(0))), x0 = Math.max(cx - s, Math.min(cx + s, X(0)));
      S.arrow(cx - s, y0, cx + s, y0, { c: 'ink', w: 'guide', draw: d });
      S.arrow(x0, cy + s * 0.75, x0, cy - s, { c: 'ink', w: 'guide', draw: d });
      for (const pts of curvePts(f, xr, yr, X, Y)) S.path(pts.filter((q) => Number.isFinite(q[0]) && Number.isFinite(q[1])), { c: 'c3', w: 'hero', draw: d });
    },
    // a vector as small bars (the same picture as the bars object)
    bars(S, cx, cy, w, ctx, b, d) {
      const v = L.flat(ctx.V[b.of]), n = v.length, mx = Math.max(1e-6, ...v.map(Math.abs)), bw = Math.min(56, (w - 20) / n - 16), H = 200;
      v.forEach((val, i) => {
        const x = cx - ((n - 1) / 2 - i) * (bw + 16), hh = (Math.abs(val) / mx) * H * d;
        S.rect(x - bw / 2, cy + H / 2 - (val >= 0 ? hh : 0), bw, hh, { c: 'c3', fc: 'c3', fill: 'shade', shadeFlat: 0.09, fillAlpha: 0.75, w: 2.4, r: 6 });
      });
      S.line(cx - w / 2 + 6, cy + H / 2, cx + w / 2 - 6, cy + H / 2, { c: 'ink', w: 'mark', draw: d });
    },
    // a reduction (sum, mean, normalise): the summation sign
    sum(S, cx, cy, w, ctx, b, d) { S.math(cx, cy, '\\Sigma', { size: 190, a: d }); },
    // the picture (same pixels as the hero shot), the input strip boxed
    image(S, cx, cy, w, ctx, b, d) {
      const io = ctx.objs[b.inner];
      if (!io) return;
      const N = io.n || 12, cs = w / N, P = picture(io, L.flat(ctx.V[io.of])), x0 = cx - w / 2, y0 = cy - w / 2;
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const x = x0 + c * cs, y = y0 + r * cs;
        S.poly([[x - 0.3, y - 0.3], [x + cs + 0.3, y - 0.3], [x + cs + 0.3, y + cs + 0.3], [x - 0.3, y + cs + 0.3]], { c: 'ink', fc: 'ink', fill: 'solid', w: 0, off: false, wobble: 0, sharp: true, fillAlpha: picA(ctx, P[r][c]) * d });
      }
      for (let i = 1; i < N; i++) {
        S.line(x0 + i * cs, y0, x0 + i * cs, y0 + w, { c: 'ink', w: 1, a: 0.16 * d, wobble: 0 });
        S.line(x0, y0 + i * cs, x0 + w, y0 + i * cs, { c: 'ink', w: 1, a: 0.16 * d, wobble: 0 });
      }
      S.rect(x0, y0, w, w, { c: 'ink', fill: null, w: 'mark', draw: d });
      if (io.strip) S.rect(x0 + io.strip[1] * cs - 4, y0 + io.strip[0] * cs - 4, 3 * cs + 8, cs + 8, { c: 'c1', fill: null, w: 'mark', a: seg(d, 0.6, 1) });
    },
    // the layer as the kit's net: nI inputs -> nO neurons, edge width = |weight|, dashed when negative
    net(S, cx, cy, w, ctx, b, d) {
      const { W, xv } = resolveNetBlockData(ctx, b), nI = W[0].length, nO = W.length;
      const mx = Math.max(1e-6, ...L.flat(W).map(Math.abs));
      const { xi, xo, iy, oy } = netGeo(cx, cy, w, nI, nO);
      for (let i = 0; i < nO; i++) for (let j = 0; j < nI; j++) S.line(xi + 26, iy(j), xo - 38, oy(i), { c: 'mute', w: 1.5 + (4.5 * Math.abs(W[i][j])) / mx, dash: W[i][j] < 0, draw: seg(d, 0.3, 1), a: 0.85 });
      for (let j = 0; j < nI; j++) {
        const xj = xv[j] != null ? cl01(xv[j]) : 0.5;
        S.circle(xi, iy(j), 24, { c: 'ink', w: 2.6, fill: 'solid', fc: 'c1', fillAlpha: 0.12 + 0.75 * xj, off: false, draw: d });
      }
      for (let i = 0; i < nO; i++) S.circle(xo, oy(i), 36, { c: 'ink', w: 'mark', fill: 'shade', fc: 'c4', draw: d });
    },
    // ReLU: a plain hinge on small axes
    hinge(S, cx, cy, w, ctx, b, d) {
      const s = w / 2 - 10;
      S.arrow(cx - s, cy + 50, cx + s, cy + 50, { c: 'ink', w: 'guide', draw: d });
      S.arrow(cx, cy + s * 0.75, cx, cy - s, { c: 'ink', w: 'guide', draw: d });
      S.line(cx - s + 8, cy + 50, cx, cy + 50, { c: 'c3', w: 'hero', draw: d });
      S.line(cx, cy + 50, cx + s - 14, cy + 50 - (s - 14), { c: 'c3', w: 'hero', draw: d });
    },
    // the output column (the kit's vector: thin brackets, separators, ink numbers, tint by size)
    vector(S, cx, cy, w, ctx, b, d) {
      const raw = ctx.V[b.of || b.out || b.in || b.id || (ctx.lay && ctx.lay.h) || 'h'];
      if (raw == null) return;
      const v = L.flat(raw), n = v.length, ch = 96, h = n * ch, x0 = cx - w / 2, y0 = cy - h / 2, mx = Math.max(1e-6, ...v.map(Math.abs));
      v.forEach((val, j) => {
        S.rect(x0 + 8, y0 + j * ch, w - 16, ch, { w: 0, fill: 'solid', fc: 'c3', fillAlpha: (0.08 + 0.36 * Math.abs(val) / mx) * d, off: false });
        if (j > 0) S.line(x0 + 10, y0 + j * ch, x0 + w - 10, y0 + j * ch, { c: 'ink', w: 1.2, a: 0.4 * d, wobble: 0 });
        S.label(cx, y0 + (j + 0.5) * ch, fmt(val), { font: 'num', size: 48, c: 'ink', a: seg(d, 0.5, 1), preserveCase: true });
      });
      const bs = { c: 'ink', w: 5, draw: d };
      S.line(x0 + 18, y0, x0, y0, bs); S.line(x0, y0, x0, y0 + h, bs); S.line(x0, y0 + h, x0 + 18, y0 + h, bs);
      S.line(x0 + w - 18, y0, x0 + w, y0, bs); S.line(x0 + w, y0, x0 + w, y0 + h, bs); S.line(x0 + w, y0 + h, x0 + w - 18, y0 + h, bs);
    },
  };

  function netGeo(cx, cy, w, nI, nO) {
    const ip = Math.min(104, 300 / Math.max(1, nI - 1)), op = Math.min(140, 300 / Math.max(1, nO - 1));
    return { xi: cx - w / 2 + 34, xo: cx + w / 2 - 44, iy: (j) => cy + (j - (nI - 1) / 2) * ip, oy: (i) => cy + (i - (nO - 1) / 2) * op };
  }
  // the weight / bias flights of a dive into a 'net' block: from the edge (i, j) (62 % of the way to neuron i) or
  // from neuron i, to the matching cell of W / b. k = flight progress (< 0: waiting on its edge).
  function edgeFlights(ctx, dc) {
    const blk = dc.blk, lay = ctx.lay;
    if (!blk || blk.icon !== 'net' || !Array.isArray(blk.inner) || !lay || !lay.W || !ctx.V[lay.W]) return [];
    const W = ctx.V[lay.W], nI = W[0].length, nO = W.length, g = netGeo(dc.cx, AY, dc.G.ws[dc.k], nI, nO);
    const scr = (q) => [dc.tx - dc.Z * dc.cx + dc.Z * q[0], dc.ty - dc.Z * AY + dc.Z * q[1]];
    const out = [], hasB = blk.inner.includes(lay.b) && ctx.V[lay.b], N = nO * nI + (hasB ? nO : 0);
    let q = 0;
    const k = (n) => (dc.p - (0.4 + (0.36 * n) / N)) / 0.16;
    if (blk.inner.includes(lay.W)) for (let i = 0; i < nO; i++) for (let j = 0; j < nI; j++, q++) {
      const a = [g.xi + 26, g.iy(j)], b = [g.xo - 38, g.oy(i)];
      out.push({ id: lay.W, i, j, val: W[i][j], c: 'c4', k: Math.min(1, k(q)), from: scr([lerp(a[0], b[0], 0.62), lerp(a[1], b[1], 0.62)]) });
    }
    if (hasB) for (let i = 0; i < nO; i++, q++) out.push({ id: lay.b, i, j: 0, val: ctx.V[lay.b][i][0], c: 'c2', k: Math.min(1, k(q)), from: scr([g.xo, g.oy(i)]) });
    return out;
  }

  // ---------- fan-out wave: the layer as N neurons (the real ones + faint extras) firing in turn ----------
  // Each neuron lights (its input lines glow), then its z cell fills: real neurons get their computed number,
  // faint ones a halftone. Then z = W x + b with the toy shapes under each symbol. `fade` = drawn by the next shot.
  const FAN = { XI: 330, XN: 930, XZ: 1420, CY: 380, tw: 210, th: 80 };
  FOVER.fanWave = function (S, st, p, ctx, fade) {
    const lay = ctx.lay || {}, V = ctx.V || {}, t = ctx.t, z = lay.z || 'z';
    // cold-test guard: a fan needs W (rows x inputs), z and x; anything missing draws nothing instead of throwing
    const Wm = lay.W != null ? V[lay.W] : null;
    if (!Array.isArray(Wm) || !Wm.length || !Array.isArray(Wm[0]) || !Wm[0].length || !Array.isArray(V[z]) || !Array.isArray(V[lay.x])) return;
    const N = Math.max(Wm.length, Number(st && st.n) || 0), real = Wm.length, nI = Wm[0].length, seed = (ctx.les && ctx.les.spec && ctx.les.spec.seed) || 7;
    const ch = Math.min(96, 520 / Math.max(1, N - 1)), yk = (k) => FAN.CY + (k - (N - 1) / 2) * ch, yi = (j) => FAN.CY + (j - (nI - 1) / 2) * 170;
    const w = (k, j) => (k < real ? V[lay.W][k][j] : Math.round((Ink.hash01(`fanW${k}:${j}`, seed) * 2 - 1) * 10) / 10);
    const mx = Math.max(...L.flat(V[lay.W]).map(Math.abs), 0.5);
    const tW = (k) => seg(p, 0.05 + (k * 0.57) / N, 0.05 + ((k + 1) * 0.57) / N + 0.05);
    const inA = fade != null ? 1 : seg(t, ctx.beat.mv0, ctx.beat.mv0 + 0.9), sc = lerp(1.12, 1, ease(inA));
    const A = fade != null ? fade : inA;
    if (A <= 0.01) return;
    S.g({ x: 960 * (1 - sc), y: 540 * (1 - sc), scale: sc, a: A }, () => {
      for (let k = 0; k < N; k++) {
        const f = tW(k), firing = f > 0 && f < 1, faint = k >= real, ka = faint ? 0.4 : 1, y = yk(k);
        for (let j = 0; j < nI; j++) {
          const wv = w(k, j);
          S.line(FAN.XI + 50, yi(j), FAN.XN - 40, y, { c: firing ? 'c4' : 'mute', w: firing ? 2 + (6 * Math.abs(wv)) / mx : 1.6, dash: wv < 0, a: firing ? 0.95 * ka : f >= 1 ? 0.35 * ka : 0.18 });
        }
        S.circle(FAN.XN, y, faint ? 26 : 32, { c: 'ink', w: faint ? 'guide' : 'mark', fill: 'solid', fc: firing ? 'c3' : 'c4', fillAlpha: firing ? 0.85 : f >= 1 ? 0.55 : 0.12, off: false, a: ka, dash: faint });
        if (firing) S.circle(FAN.XN, y, 46, { c: 'c3', w: 'guide', fill: null, a: Math.sin(Math.PI * f) * ka });
        // its z cell
        const land = seg(f, 0.45, 0.95), done = f >= 0.95;
        S.g({ a: ka }, () => {
          tile(S, FAN.XZ, y, FAN.tw, ch, 'ink', faint ? 'c4' : 'c3', faint ? 0.6 : 1);
          if (done && !faint) S.rect(FAN.XZ - FAN.tw / 2 + 7, y - ch / 2 + 8, FAN.tw - 14, ch - 16, { w: 0, fill: 'solid', fc: 'c3', fillAlpha: 0.22, off: false, r: 10 });
          if (!faint && done && V[z][k]) S.label(FAN.XZ, y + 2, fmt(V[z][k][0]), { font: 'num', size: 56, c: 'ink', preserveCase: true });
        });
        if (!faint && V[z][k]) flyTrail(S, [FAN.XN + 50, y], [FAN.XZ, y], land < 1 ? land : 0, fmt(V[z][k][0]), 'ink', 60, 30);
        else if (land > 0 && land < 1) S.dot(lerp(FAN.XN + 50, FAN.XZ, ease(land)), y, 9, { c: 'c4', fill: 'solid', a: ka });
      }
      // inputs
      L.flat(V[lay.x]).forEach((v, j) => {
        const y = yi(j);
        S.circle(FAN.XI, y, 46, { c: 'ink', w: 'mark', fill: 'solid', fc: 'c1', fillAlpha: 0.12 + 0.7 * v, off: false });
        S.math(FAN.XI, y, `x_{${j + 1}}`, { size: 48 });
        S.label(FAN.XI - 80, y, fmt(v), { font: 'num', size: 56, c: 'ink', anchor: 'end', preserveCase: true });
      });
      // bracket only around the real cells: that is the toy z
      const zy0 = yk(0) - ch / 2 - 6, zy1 = yk(real - 1) + ch / 2 + 6, zx0 = FAN.XZ - FAN.tw / 2 - 18, zx1 = FAN.XZ + FAN.tw / 2 + 18, br = { c: 'ink', w: 7 };
      S.line(zx0 + 28, zy0, zx0, zy0, br); S.line(zx0, zy0, zx0, zy1, br); S.line(zx0, zy1, zx0 + 28, zy1, br);
      S.line(zx1 - 28, zy0, zx1, zy0, br); S.line(zx1, zy0, zx1, zy1, br); S.line(zx1, zy1, zx1 - 28, zy1, br);
      S.math(zx0 - 30, (zy0 + zy1) / 2, 'z', { size: 110, anchor: 'end' });
    });
    const opA = fade != null ? fade : seg(p, 0.68, 0.84);
    if (opA > 0.01) S.g({ a: opA }, () => drawOpCard(S, ctx, fade != null ? 1 : opA));
  };
  // the whole layer in one line: z = W x + b, with each symbol's shape (from lmath) printed under it
  function drawOpCard(S, ctx, k) {
    const lay = ctx.lay, V = ctx.V, y = 850, cy = 975;
    const s = 1 + 0.05 * (1 - k);
    const parts = [[560, 'z', 'ink', lay.z || 'z'], [690, '=', null], [835, 'W', 'c4', lay.W], [985, 'x', 'c1', lay.x], [1120, '+', null], [1255, 'b', 'c2', lay.b]];
    S.g({ x: 905 * (1 - s), y: 900 * (1 - s), scale: s }, () => {
      for (const [x, sym, c, id] of parts) {
        S.math(x, y, c ? tex(c, sym) : sym, { size: 130 });
        if (id && V[id]) S.tag(x, cy, shapeTex(V[id]), { math: true, size: 50, c: c === 'ink' ? 'c3' : c, rot: 0 });
      }
    });
  }

  function drawCrumb(S, ctx) {
    const { beat, prevBeat, t } = ctx;
    const minLen = (ctx.les.crumbRoot === '' || ctx.les.crumbRoot === null) ? 1 : 2;
    const show = (b) => (b && b.level === 'inner' && b.crumb.length >= minLen ? b.crumb.join(' / ') : '');
    const cur = show(beat), old = show(prevBeat);
    const k = seg(t, beat.mv0, beat.mv0 + 0.6);
    const one = (str, a) => {
      if (!str || a <= 0.01) return;
      const w = roleW(str, 40) * 0.95 + 40;
      S.g({ dim: false, a }, () => S.tag(150 + w / 2, 128, str, { size: 40, c: 'c1', rot: -1.5, a }));
    };
    if (old !== cur) { one(old, 1 - k); one(cur, k); } else one(cur, 1);
  }
  // ---------- questions: a think stop (`think.q`, before its reveal) and a closing question (`q`, after the work) ----------
  // One voice: handwriting (the look's `hand` font), sentence case, ink, with a small answer-colour "?" mark.
  // How it is asked is `qStyle`: per beat (beat.qStyle), else per lesson (spec.qStyle), else QSTYLE:
  //   'bubble' a thought bubble next to the part being asked about (think.at = object id; else the focused part,
  //            the glowing object, or the shot's first object), in the free space, dots trailing toward the part.
  //            When the frame has no clean spot for it, the beat asks with 'pause' instead.
  //   'pause'  the scene fades back and the question takes the middle: a real stop. A think lifts it when the
  //            reveal starts; a closing question lifts it at the end of the beat.
  const QSTYLE = 'bubble';
  const FQ = { hold: 2.6, lead: 0.4 };
  const QF = { size: 50, lh: 64, chars: 22, pad: 40 };
  function wrapQ(str, n) {
    const out = [];
    for (const w of String(str).split(/\s+/)) { const l = out[out.length - 1]; if (l && (l + ' ' + w).length <= n) out[out.length - 1] = l + ' ' + w; else out.push(w); }
    return out;
  }
  const qW = (str, size) => str.length * size * 0.56;   // Shantell Sans, measured ~0.54 em per char
  // the "?" mark that says: your turn. V5: the shared cloud stamp (W2-B, Ink.fx.qMark style 'cloud'); this file
  // carries an identical fallback so lesson pages that do not load engine/fx.js draw the same mark.
  function cloudPts(cx, cy, r, bumps = 7) {
    const out = [];
    for (let i = 0; i < 84; i++) {
      const ang = (i / 84) * Math.PI * 2, q = r * (0.84 + 0.2 * Math.abs(Math.sin((bumps / 2) * ang + 0.35)));
      out.push([cx + q * Math.cos(ang), cy + q * Math.sin(ang)]);
    }
    return out;
  }
  function qMark(S, cx, cy, r, a, opts) {
    const o = opts || {};
    if (Ink.fx && typeof Ink.fx.qMark === 'function') return Ink.fx.qMark(S, cx, cy, r, Object.assign({ a, style: 'cloud' }, o));
    const badgeC = o.c || 'c3';
    const riso = (Ink.micro && typeof Ink.micro.isRiso === 'function' && Ink.micro.isRiso(S)) || (typeof S.cell === 'function' && typeof S.pip === 'function');
    if (riso) {
      S.cell(cloudPts(cx, cy, r, 7), { c: badgeC, a, seed: 300 + Math.round(r) });
      if (o.pips !== false) {
        S.pip(cx - r * 0.98, cy + r * 0.9, Math.max(3, r * 0.17), { c: badgeC, a, seed: 311 });
        S.pip(cx - r * 1.28, cy + r * 1.2, Math.max(2.4, r * 0.1), { c: badgeC, a, seed: 312 });
      }
    } else {
      S.poly(cloudPts(cx, cy, r, 7), { c: badgeC, fc: badgeC, fill: 'solid', w: 0, a });
    }
    // the "?" drawn as a stroke: hook arc + neck + stem, then a separate dot
    const hc = [cx, cy - r * 0.2], R0 = r * 0.27, hook = [];
    for (let i = 0; i <= 18; i++) { const d = ((195 + (220 * i) / 18) * Math.PI) / 180; hook.push([hc[0] + R0 * Math.cos(d), hc[1] + R0 * Math.sin(d)]); }
    hook.push([cx + r * 0.02, cy + r * 0.12], [cx, cy + r * 0.24]);
    const g = riso && S && S.pal && S.pal.dark ? 'deep' : 'ink', w = Math.max(4, r * 0.15);
    S.path(hook, { c: g, w, wobble: 0, a });
    S.dot(cx, cy + r * 0.48, Math.max(2.6, w * 0.62), { c: g, fc: g, fill: 'solid', w: 0, a });
  }
  // V5 drafting helpers (Ink.micro when the page loads it, else the same marks from S primitives)
  function lessonArrow(S, pts, c, w, a) {
    if (Ink.micro && typeof Ink.micro.bluntArrow === 'function' && Ink.micro.isRiso && Ink.micro.isRiso(S)) {
      S.g({ a }, () => Ink.micro.bluntArrow(S, pts, { c, w, bar: true }));
      return;
    }
    S.path(pts, { c, w, wobble: 0, a });
    const [p0, p1] = [pts[pts.length - 2], pts[pts.length - 1]], L0 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
    const nx = -(p1[1] - p0[1]) / L0, ny = (p1[0] - p0[0]) / L0;
    S.line(p1[0] - nx * 12, p1[1] - ny * 12, p1[0] + nx * 12, p1[1] + ny * 12, { c, w: w + 1, wobble: 0, a });
  }
  function lessonDimLine(S, x1, y1, x2, y2, label, a) {
    if (Ink.micro && typeof Ink.micro.dimLine === 'function' && Ink.micro.isRiso && Ink.micro.isRiso(S)) {
      S.g({ a }, () => Ink.micro.dimLine(S, x1, y1, x2, y2, { label, witness: true, noCut: true }));
      return;
    }
    S.line(x1, y1, x2, y2, { c: 'mute', w: 'guide', a, noCut: true });
    [[x1, y1], [x2, y2]].forEach(([x, y]) => S.dot(x, y, 5, { c: 'mute', fill: 'solid', a }));
    if (label) S.label((x1 + x2) / 2 + 30, (y1 + y2) / 2, label, { size: 36, c: 'mute', anchor: 'start', preserveCase: true, a });
  }
  // V5 locked B: a viewfinder cut frame (stock ground + four c3 corner brackets + shot name + "cut n / N").
  // box { x, y, w, h } in stage px; opts { name, index, total, c ('c3'), a, seed, k (bracket length) }.
  function cutFrame(S, box, opts) {
    const o = opts || {}, c = o.c || 'c3', a = o.a != null ? o.a : 1;
    if (!box || !(box.w > 40 && box.h > 40) || a <= 0.002) return null;
    S.g({ a }, () => {
      S.plotBox(box.x, box.y, box.w, box.h, { seed: o.seed != null ? o.seed : 48 });
      const k = o.k || Math.min(52, box.w * 0.08, box.h * 0.14), ix = box.x + 40, iy = box.y + 70, iw = box.w - 80, ih = box.h - 110;
      if (iw > 2 * k && ih > 2 * k) {
        [[ix, iy, 1, 1], [ix + iw, iy, -1, 1], [ix, iy + ih, 1, -1], [ix + iw, iy + ih, -1, -1]]
          .forEach(([px, py, sx, sy]) => S.path([[px + sx * k, py], [px, py], [px, py + sy * k]], { c, w: 7, wobble: 0 }));
      }
      if (o.name) S.label(box.x + 30, box.y + 40, String(o.name).toUpperCase(), { size: 34, c, anchor: 'start', font: 'display', preserveCase: true });
      if (o.index != null && o.total != null) S.label(box.x + box.w - 24, box.y + 40, `cut ${o.index} / ${o.total}`, { size: 34, c: 'mute', anchor: 'end', preserveCase: true });
    });
    return { x: box.x + 40, y: box.y + 70, w: box.w - 80, h: box.h - 110 };
  }
  // screen rects of everything on stage (to keep notes and bubbles off the content)
  function stageRects(ctx) {
    const out = [];
    if (!ctx.toScreen) return out;
    for (const id in ctx.pose) {
      const p = ctx.pose[id], o = ctx.objs[id];
      if (!p || p.a <= 0.05 || !o || o.kind === 'arch' || p.mode === 'mini') continue;
      let r;
      if (o.kind === 'tensor' || o.kind === 'bars') r = labelRect(o, ctx.V, p);
      else { const b = boxFor(o, ctx.V, p.mode, p); r = { x0: p.x - b.l * p.s, y0: p.y - b.t * p.s, x1: p.x + b.r * p.s, y1: p.y + b.b * p.s }; }
      const q0 = ctx.toScreen([r.x0, r.y0]), q1 = ctx.toScreen([r.x1, r.y1]);
      out.push([q0[0], q0[1], q1[0], q1[1]]);
    }
    for (const q of ctx.beat.stageOps || []) { const c = ctx.toScreen([q.x, q.y]), k = 50 * ctx.camZ; out.push([c[0] - k, c[1] - k, c[0] + k, c[1] + k]); }
    return out;
  }
  // where a card of the question goes: try wraps from wide to narrow and a grid over the free frame; the spot that
  // covers nothing drawn (padded 30 px) and sits nearest `near` wins
  function qCard(ctx, str, near, extraW, pad) {
    const m = pad || 30, rects = stageRects(ctx).map((r) => [r[0] - m, r[1] - m, r[2] + m, r[3] + m]);
    let best = null;
    for (const n of [22, 17, 13, 10]) {
      const lines = wrapQ(str, n), w = Math.max(...lines.map((l) => qW(l, QF.size))) + 2 * QF.pad + (extraW || 0), h = lines.length * QF.lh + 2 * QF.pad;
      const X0 = 100, X1 = 1820 - w, Y0 = 205, Y1 = 990 - h;
      if (X1 < X0 || Y1 < Y0) continue;
      for (let i = 0; i <= 24; i++) for (let j = 0; j <= 14; j++) {
        const x = X0 + ((X1 - X0) * i) / 24, y = Y0 + ((Y1 - Y0) * j) / 14;
        const o = rects.reduce((q, r) => q + overlap([x, y, x + w, y + h], r), 0);
        const sc = o * 20 + Math.hypot(x + w / 2 - near[0], y + h / 2 - near[1]) + 40 * lines.length;
        if (!best || sc < best.sc) best = { x, y, w, h, lines, sc };
      }
    }
    return best;
  }
  const overlap = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  // the part a bubble points at: think.at, else the focused part, else the shot's first object
  function qTarget(ctx) {
    const { beat } = ctx, th = beat.spec.think || {};
    const glow = Object.keys(ctx.pose).find((k) => ctx.pose[k] && ctx.pose[k].f > 0.5 && ctx.pose[k].a > 0.5);
    const id = th.at || (ctx.focus && ctx.focus.k > 0.5 ? ctx.focus.id : glow || shotIds(beat.shot, ctx.objs)[0]);
    const o = ctx.objs[id], p = ctx.pose[id];
    if (!o || !p || !ctx.toScreen) return null;
    const part = !th.at && ctx.focus && ctx.focus.id === id ? ctx.focus.part : null;
    const r = partRect(o, ctx.V, p, part), a = ctx.toScreen([r.x0, r.y0]), b = ctx.toScreen([r.x1, r.y1]);
    const L = part ? r : o.kind === 'tensor' || o.kind === 'bars' ? labelRect(o, ctx.V, p) : r, la = ctx.toScreen([L.x0, L.y0]), lb = ctx.toScreen([L.x1, L.y1]);
    return Object.assign([a[0], a[1], b[0], b[1]], { label: [la[0] - 10, la[1] - 10, lb[0] + 10, lb[1] + 10] });
  }
  const QDRAW = {
    // V5 locked B · drafting card: stock card + c3 tab bar + "?" stamp on the top-right corner, and an elbow leader
    // from the card to the part it asks about (landing on the near edge of the part's label box, at its centre line)
    bubble(S, ctx, str, a, dim, plan) {
      const { tg, card } = plan, { x, y, w, h, lines } = card, cc = [x + w / 2, y + h / 2], k = 0.85 + 0.15 * ease(a);
      const tl = tg.label || tg, tcx = (tg[0] + tg[2]) / 2, tcy = (tg[1] + tg[3]) / 2;
      let pts;
      if (tl[1] > y + h + 20 || tl[3] < y - 20) {
        const below = tl[1] > y + h, ey = below ? tl[1] - 6 : tl[3] + 6;
        if (tcx > x + 30 && tcx < x + w - 30) pts = [[tcx, below ? y + h + 8 : y - 8], [tcx, ey]];
        else { const sx = tcx < x ? x - 8 : x + w + 8; pts = [[sx, cc[1]], [tcx, cc[1]], [tcx, ey]]; }
      } else {
        const left = tcx < cc[0];
        pts = [[left ? x - 8 : x + w + 8, cc[1]], [left ? tl[2] + 6 : tl[0] - 6, cc[1]]];
        if (Math.abs(tcy - cc[1]) > 8) pts.push([pts[1][0], tcy]);
      }
      S.g({ dim: false, a }, () => {
        lessonArrow(S, pts, 'ink', 4, 1);
        S.g({ x: cc[0], y: cc[1], scale: k }, () => {
          S.plotBox(-w / 2, -h / 2, w, h, { seed: 44 });
          if (typeof S.tagBody === 'function') S.tagBody({ x: -w / 2 + 12, y: -h / 2 + 16, w: 2, h: h - 32 }, { c: 'c3', padX: 4, padY: 0 });
          lines.forEach((l, i) => S.label(8, -h / 2 + QF.pad + QF.lh * (i + 0.5) + 6, l, { font: 'hand', size: QF.size, c: 'ink', preserveCase: true }));
          qMark(S, w / 2 - 4, -h / 2 + 4, 24, 1);
        });
      });
    },
    // V5 locked B: deep scrim + centred stock card with the "?" stamp; the rest of the stage dims to 0.30
    pause(S, ctx, str, a) {
      const lines = wrapQ(str, 24), fsz = 76, lh = 92;
      const cw = Math.min(1500, Math.max(560, ...lines.map((l) => qW(l, fsz))) + 140), ch = 150 + lines.length * lh + 40;
      const x0 = 960 - cw / 2, y0 = 540 - ch / 2;
      if (typeof S.focus === 'function' && a > 0.01) S.focus({ style: 'none', dim: 0.30 });
      S.g({ dim: false, a }, () => {
        S.rect(-20, -20, 1960, 1120, { w: 0, fill: 'solid', fc: 'deep', fillAlpha: 0.8, off: false });
        S.g({ live: a > 0.01 ? 1 : undefined }, () => {
          S.plotBox(x0, y0, cw, ch, { seed: 46 });
          qMark(S, 960, y0 + 82, 44, 1);
          lines.forEach((l, i) => S.label(960, y0 + 150 + lh * (i + 0.5), l, { font: 'hand', size: fsz, c: 'ink', preserveCase: true }));
        });
      });
    },
  };
  // the beat's question now: its words, how far it is shown (a), and how far a pause stills the scene (dim)
  function qNow(ctx) {
    const { beat, t } = ctx, th = beat.steps.find((s) => s.verb === 'think');
    if (th) {
      const rev = beat.steps.find((s) => s.t0 > th.t0) || th, on = seg(t, th.t0, th.t0 + 0.5);
      // a bubble stays through the reveal; a pause lifts as soon as the reveal starts
      return { str: th.q, a: on * (1 - seg(t, rev.t1, rev.t1 + 0.6)), dim: on * (1 - seg(t, rev.t0, rev.t0 + 0.6)) };
    }
    if (!beat.q) return null;
    const t0 = beat.qAt + FQ.lead, on = seg(t, t0, t0 + 0.5), off = 1 - seg(t, beat.t1 - 0.6, beat.t1);
    return { str: beat.q, a: on, dim: on * off };
  }
  // which style asks it: beat, lesson, default; a bubble with no clean spot becomes a pause. The choice and the
  // bubble's spot are kept for the beat while the spot stays clean (no jumping from frame to frame).
  const QPLAN = new WeakMap();
  function qPlan(ctx, str) {
    const { beat } = ctx, want = (beat.spec && beat.spec.qStyle) || ctx.les.spec.qStyle || QSTYLE;
    if (want !== 'bubble' || !ctx.toScreen) return { style: want === 'bubble' ? 'pause' : want };
    const rects = stageRects(ctx).map((r) => [r[0] - 16, r[1] - 16, r[2] + 16, r[3] + 16]);
    const clean = (c) => c && rects.every((r) => overlap([c.x, c.y, c.x + c.w, c.y + c.h], r) === 0);
    const old = QPLAN.get(beat);
    if (old && old.str === str && (old.style === 'pause' || clean(old.card))) return old;
    const tg = qTarget(ctx), card = tg && qCard(ctx, str, [(tg[0] + tg[2]) / 2, (tg[1] + tg[3]) / 2], 20, 70);
    const plan = { str, style: tg && clean(card) ? 'bubble' : 'pause', tg, card };
    QPLAN.set(beat, plan);
    return plan;
  }
  // how far a 'pause' question has stilled the scene (0..1); a bubble never dims it
  function qPauseDim(ctx) {
    const q = qNow(ctx);
    if (!q || q.dim <= 0.001) return 0;
    return qPlan(ctx, q.str).style === 'pause' ? q.dim : 0;
  }
  function drawThink(S, ctx) {
    const q = qNow(ctx);
    if (!q || (q.a <= 0.01 && q.dim <= 0.01)) return;
    const plan = qPlan(ctx, q.str), a = plan.style === 'pause' ? q.dim : q.a;
    if (a > 0.01) (QDRAW[plan.style] || QDRAW.pause)(S, ctx, q.str, a, q.dim, plan);
  }

  // =====================================================================================================
  // GENERAL CALC. Any object whose data comes from an op (spec `ops`) is worked out on stage with ONE verb:
  //   ['calc', outId, { style?, cells?, plot?, slow?, hold? }]
  // The style follows the op unless named:
  //   map  -> 'curve' (the value rides the function's curve when that plot is in the shot) | 'chip' (a -> f -> r)
  //   add / sub / mul / div -> 'each' (cell by cell: a op b = r on a line under the stage)
  //   sum  -> 'sum' (the values drop into one line and add up)
  //   dot  -> 'dot'; matvec -> 'rows' (one dot product per row); pick -> 'pick' (the part lifts out of the whole)
  // The first cell runs slow, the rest quick. Results fly into their cells (blank objects fill as they land).
  // =====================================================================================================
  const CALC = { slow: 2.6, fast: 1.25, curve: 3.4, curveFast: 1.9, sumPer: 0.8, sumTail: 2.6, pickPer: 0.45, pickFly: 1.0, pickTail: 0.9, dotPer: 0.9, dotTail: 2.3, dotFast: 0.45, dotFastTail: 2.0 };
  const LIFT = 150;
  // after a work line: the shot glides back to the middle of the free space, pushed in at most SETTLE.zoom
  const SETTLE = { lead: 0.2, dur: 0.9, zoom: 1.3, top: 200, bot: 110, botQ: 190, side: 130 };
  function settleCam(beat, objs, V) {
    const c = beat.cam, P = beat.poses;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (a, b, cc, d) => { x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, cc); y1 = Math.max(y1, d); };
    for (const id in P) {
      const p = P[id], o = objs[id];
      if (!p || p.a <= 0.05 || !o || o.kind === 'arch' || p.mode === 'mini') continue;
      if (o.kind === 'tensor' || o.kind === 'bars') {
        // the whole object with its symbol, index notes, NAME on top (it can be wider than the matrix) and shape
        const r = labelRect(o, V, p), nh = (roleW((o.role || '').toUpperCase(), 58) / 2 + 20) * p.s, cx = (r.x0 + r.x1) / 2;
        add(Math.min(r.x0, cx - nh), r.y0, Math.max(r.x1, cx + nh), r.y1);
      } else {
        const b = boxFor(o, V, p.mode, p);
        add(p.x - b.l * p.s, p.y - b.t * p.s, p.x + b.r * p.s, p.y + b.b * p.s);
      }
    }
    for (const q of beat.stageOps || []) add(q.x - 50, q.y - 50, q.x + 50, q.y + 50);
    if (!isFinite(x0)) return c;
    const top = SETTLE.top, bot = 1080 - (beat.spec.q || beat.spec.think ? SETTLE.botQ : SETTLE.bot), L = SETTLE.side, R = 1920 - SETTLE.side;
    const Z = Math.max(c.zoom, Math.min(c.zoom * SETTLE.zoom, (bot - top) / (y1 - y0), (R - L) / (x1 - x0)));
    return { zoom: Z, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 - ((top + bot) / 2 - 540) / Z };
  }
  const WL = { y: 870, size: 84, sym: 52, symDy: -96 };
  const ACT_TEX = { exp: (q) => `e^{${q}}`, relu: (q) => `\\max(0,\\,${q})`, sigmoid: (q) => `\\sigma(${q})`, tanh: (q) => `\\tanh(${q})`, square: (q) => `(${q})^2`, abs: (q) => `|${q}|`, identity: (q) => q };
  const OP_TEX = { add: '+', sub: '-', mul: '\\times', div: '\\div' };
  const needsLine = (beat) => beat.steps.some((q) => q.verb === 'calc' && q.style !== 'curve' && q.style !== 'pick');

  // the objects a shot puts on stage
  function shotIds(sh, objs) {
    switch (sh.kind) {
      case 'hero': case 'focus': return [sh.id];
      case 'dock': return [sh.id, sh.dock];
      case 'meet': return [sh.a, sh.b];
      case 'stage': return sh.items.map((it) => (it && typeof it === 'object' ? it.id : it)).filter((id) => objs[id]);
      case 'dive': { const b = archBlock(objs, sh); return [].concat(b.inner || [], b.in || []); }
      default: return [];
    }
  }
  const mapPlot = (op, env) => shotIds(env.sh, env.objs).find((id) => env.objs[id].kind === 'plot' && env.objs[id].fn === op.act) || null;
  const pickSrc = (op, i, j) => (op.row != null ? [op.row, j] : op.col != null ? [i, op.col] : op.cell ? [op.cell[0], op.cell[1]] : [i, j]);

  function calcPlan(st, outId, env) {
    const { objs, V, les } = env, o = objs[outId];
    if (!o || !o.of) throw new Error(`lesson: calc needs the id of an object with "of" (got "${outId}")`);
    const op = les.opFor(o.of);
    if (!op) throw new Error(`lesson: calc "${outId}": no op in "ops" makes "${o.of}"`);
    const R = V[o.of];
    st.out = outId; st.op = op;
    let cells = [];
    for (let i = 0; i < R.length; i++) for (let j = 0; j < R[0].length; j++) cells.push([i, j]);
    if (st.opt.cells) cells = st.opt.cells.map((c) => (Array.isArray(c) ? c : [c, 0]));
    const auto = { map: mapPlot(op, env) ? 'curve' : 'chip', sum: 'sum', dot: 'dot', matvec: 'rows', pick: 'pick' };
    st.style = st.opt.style || auto[op.fn] || 'each';
    if (st.style === 'curve') {
      st.plot = st.opt.plot || mapPlot(op, env);
      if (!st.plot) throw new Error(`lesson: calc "${outId}" (style curve) needs a plot with fn "${op.act}" in the shot`);
    }
    st.cells = cells; st.tk = []; st.dk = []; st.per = []; st.lands = [];
    if (st.style === 'sum') {
      st.k = L.flat(V[op.of]).length;
      st.dur = st.k * CALC.sumPer + CALC.sumTail;
      st.lands.push([0, 0, st.k * CALC.sumPer + 2.4]);
    } else if (st.style === 'pick') {
      cells.forEach((c, q) => st.lands.push([c[0], c[1], q * CALC.pickPer + CALC.pickFly]));
      st.dur = (cells.length - 1) * CALC.pickPer + CALC.pickFly + CALC.pickTail;
    } else {
      let T = 0;
      const kk = st.style === 'rows' ? V[op.W][0].length : st.style === 'dot' ? L.flat(V[op.a]).length : 0;
      cells.forEach((c, q) => {
        const slow = q === 0 || st.opt.slow;
        let d, per = 0;
        if (kk) { per = slow ? CALC.dotPer : CALC.dotFast; d = kk * per + (slow ? CALC.dotTail : CALC.dotFastTail); }
        else d = st.style === 'curve' ? (slow ? CALC.curve : CALC.curveFast) : slow ? CALC.slow : CALC.fast;
        st.tk.push(T); st.dk.push(d); st.per.push(per); st.lands.push([c[0], c[1], T + d * 0.92]);
        T += d;
      });
      st.kk = kk; st.dur = T;
    }
    st.hold = st.opt.hold != null ? st.opt.hold : 1.0;
  }

  // the posed object that shows data key `key` (tensor or bars), the most visible one first
  function objFor(ctx, key) {
    let best = null;
    for (const id in ctx.objs) {
      const o = ctx.objs[id], p = ctx.pose[id];
      if (o.of !== key || (o.kind !== 'tensor' && o.kind !== 'bars') || !p || p.a <= 0.05) continue;
      if (!best || p.a > ctx.pose[best].a) best = id;
    }
    return best;
  }
  function symOf(ctx, key) {
    const id = objFor(ctx, key) || Object.keys(ctx.objs).find((q) => ctx.objs[q].of === key);
    const o = id ? ctx.objs[id] : null;
    return { s: (o && o.sym) || key, c: o && o.c && o.c !== 'ink' ? o.c : null, cell: o && o.cellTex };
  }
  // index text of a cell: column -> i, row -> j, matrix -> ij, 1 x 1 -> none
  const idxTex = (v, i, j) => { const n = v.length, m = v[0].length; return n === 1 && m === 1 ? '' : m === 1 ? `${i + 1}` : n === 1 ? `${j + 1}` : `${i + 1}${j + 1}`; };
  // `cellTex` names one cell in a calc line ('#' = its index, e.g. 'W_{#2}' for a lifted column 2); else sym_index
  const symCell = (ctx, key, v, i, j) => { const q = symOf(ctx, key), ix = idxTex(v, i, j); return tex(q.c, q.cell ? q.cell.replace(/#/g, ix) : ix ? `${q.s}_{${ix}}` : q.s); };
  const bcastIdx = (B, i, j) => [B.length === 1 ? 0 : i, B[0].length === 1 ? 0 : j];
  const flatIdx = (v, q) => [Math.floor(q / v[0].length), q % v[0].length];
  const srcScr = (ctx, key, i, j) => { const id = objFor(ctx, key); return id ? cellScr(ctx, id, i, j) : null; };
  const numSize = (c) => (c ? Math.max(36, 66 * c[2]) : 60);
  function cellTime(st, t) {
    for (let q = st.tk.length - 1; q >= 0; q--) if (t >= st.t0 + st.tk[q]) return { q, u: cl01((t - st.t0 - st.tk[q]) / st.dk[q]), T: t - st.t0 - st.tk[q] };
    return null;
  }
  // a value on the work line: it flies there from its cell, or fades in when no object on stage shows it
  function numOnLine(S, from, to, f, str, c, a, size) {
    if (f <= 0 || a <= 0.01) return;
    if (from && f < 1) { flyTrail(S, from, to, f, str, c, [numSize(from), size || WL.size], 50, true); return; }
    S.label(to[0], to[1], str, { font: 'num', size: size || WL.size, c, a: a * (from ? 1 : f), preserveCase: true });
  }
  // the result: pops on the line (answer colour, its symbol above), then flies into its cell. Times in s.
  function landResult(S, st, ctx, at, T, w, rv, i, j, sym, size) {
    const pop = seg(T, w[0], w[1]), fly = seg(T, w[2], w[3]), dst = cellScr(ctx, st.out, i, j), sz = size || WL.size * 1.15;
    if (pop <= 0) return;
    const sa = pop * (1 - seg(T, w[2], w[2] + 0.25));
    if (sa > 0.01 && sym) S.math(at[0], at[1] + WL.symDy, sym, { size: WL.sym, a: sa });
    if (!dst) { const a = pop * (1 - seg(T, w[2], w[3])); if (a > 0.01) S.label(at[0], at[1], fmt(rv), { font: 'num', size: sz, c: 'c3', a, preserveCase: true }); return; }
    if (fly <= 0) S.g({ x: at[0], y: at[1], scale: 1 + 0.3 * Math.exp(-Math.max(0, T - w[0]) * 8), a: pop }, () => S.label(0, 0, fmt(rv), { font: 'num', size: sz, c: 'c3', preserveCase: true }));
    flyTrail(S, at, dst, fly, fmt(rv), 'c3', [sz, numSize(dst)], -60);
  }
  // a line of terms that adds up (sum, dot, rows): slots for the terms and one for the total
  function termSlots(k) {
    const sp = Math.min(270, 1560 / (k + 1));
    return { sp, xs: Array.from({ length: k + 1 }, (_, q) => 960 + (q - k / 2) * sp), size: Math.min(WL.size, sp * 0.36) };
  }

  const FN_SHORT = { sigmoid: 'σ', relu: 'ReLU', tanh: 'tanh', exp: 'exp', identity: 'id', square: 'x²', abs: '|x|' };
  const CALCDRAW = {
    // a op b = r, one cell at a time (b may be one number for every cell)
    each(S, st, p, ctx) {
      const ct = cellTime(st, ctx.t);
      if (!ct || ct.u >= 1) return;
      const { V } = ctx, op = st.op, [i, j] = st.cells[ct.q], u = ct.u, d = st.dk[ct.q], y = WL.y, rk = ctx.objs[st.out].of;
      const A = V[op.a], num = typeof op.b === 'number', B = num ? null : V[op.b], R = V[rk];
      const [bi, bj] = num ? [0, 0] : bcastIdx(B, i, j), av = A[i][j], bv = num ? op.b : B[bi][bj];
      const X = { a: 960 - 400, op: 960 - 200, b: 960, eq: 960 + 200, r: 960 + 410 };
      const qa = symOf(ctx, op.a), qb = num ? { c: null } : symOf(ctx, op.b);
      const gone = 1 - seg(u, 0.64, 0.76), la = seg(u, 0.24, 0.36) * (1 - seg(u, 0.66, 0.76));
      numOnLine(S, srcScr(ctx, op.a, i, j), [X.a, y], seg(u, 0.02, 0.3), fmt(av), qa.c || 'ink', gone);
      numOnLine(S, num ? null : srcScr(ctx, op.b, bi, bj), [X.b, y], seg(u, 0.1, 0.38), fmt(bv), qb.c || 'ink', gone);
      const oa = seg(u, 0.3, 0.4) * gone;
      if (oa > 0.01) { S.math(X.op, y, OP_TEX[op.fn], { size: 72, a: oa }); S.math(X.eq, y, '=', { size: 72, a: oa }); }
      if (la > 0.01) {
        S.math(X.a, y + WL.symDy, symCell(ctx, op.a, A, i, j), { size: WL.sym, a: la });
        if (!num) S.math(X.b, y + WL.symDy, symCell(ctx, op.b, B, bi, bj), { size: WL.sym, a: la });
      }
      landResult(S, st, ctx, [X.r, y], u * d, [0.45 * d, 0.58 * d, 0.66 * d, 0.92 * d], R[i][j], i, j, symCell(ctx, rk, R, i, j));
    },
    // a -> f -> r: the function written over the arrow (no plot on stage)
    chip(S, st, p, ctx) {
      const ct = cellTime(st, ctx.t);
      if (!ct || ct.u >= 1) return;
      const { V } = ctx, op = st.op, [i, j] = st.cells[ct.q], u = ct.u, d = st.dk[ct.q], y = WL.y, rk = ctx.objs[st.out].of;
      const A = V[op.of], R = V[rk], xa = 960 - 340, xr = 960 + 360, qa = symOf(ctx, op.of);
      const gone = 1 - seg(u, 0.64, 0.76), la = seg(u, 0.24, 0.36) * (1 - seg(u, 0.66, 0.76));
      numOnLine(S, srcScr(ctx, op.of, i, j), [xa, y], seg(u, 0.02, 0.3), fmt(A[i][j]), qa.c || 'ink', gone);
      const ar = ease(seg(u, 0.3, 0.45));
      if (ar > 0.01 && gone > 0.01) S.arrow(xa + 130, y, lerp(xa + 130, xr - 150, ar), y, { c: 'ink', w: 'mark', a: gone });
      if (la > 0.01) {
        const si = symCell(ctx, op.of, A, i, j);
        S.math(xa, y + WL.symDy, si, { size: WL.sym, a: la });
        S.math((xa + xr) / 2 - 10, y - 56, (ACT_TEX[op.act] || ((q) => `${op.act}(${q})`))(si), { size: WL.sym, a: la * seg(u, 0.3, 0.45) });
      }
      landResult(S, st, ctx, [xr, y], u * d, [0.45 * d, 0.58 * d, 0.66 * d, 0.92 * d], R[i][j], i, j, symCell(ctx, rk, R, i, j));
    },
    // the value rides the function's own curve: up from the x axis to the curve, across to the y axis
    curve(S, st, p, ctx) {
      const ct = cellTime(st, ctx.t), pz = ctx.pose[st.plot];
      if (!ct || ct.u >= 1 || !pz) return;
      const { V } = ctx, op = st.op, [i, j] = st.cells[ct.q], u = ct.u, A = V[op.of], R = V[ctx.objs[st.out].of];
      const g = plotGeo(ctx.objs[st.plot]), av = A[i][j], rv = R[i][j];
      const P = (xv, yv) => ctx.toScreen([pz.x + pz.s * g.px(Math.max(g.xr[0], Math.min(g.xr[1], xv))), pz.y + pz.s * g.py(Math.max(g.yr[0], Math.min(g.yr[1], yv)))]);
      const fs = Math.max(48, Math.min(72, 44 * ctx.camZ * pz.s)), qa = symOf(ctx, op.of);
      const xAx = P(av, 0), under = [xAx[0], xAx[1] + fs * 1.05];
      numOnLine(S, srcScr(ctx, op.of, i, j), under, seg(u, 0, 0.2), fmt(av), qa.c || 'ink', 1 - seg(u, 0.84, 0.94), fs);
      if (u < 0.2) return;
      const r = ease(seg(u, 0.24, 0.5)), pt = P(av, lerp(Math.max(g.yr[0], 0), rv, r));
      S.line(xAx[0], xAx[1], pt[0], pt[1], { c: 'mute', w: 'guide', dash: true });
      // V5 locked B: the rise as a drafting dim line named by the function, a hollow pip on the curve
      if (r > 0.05 && Math.abs(pt[1] - xAx[1]) > 30) lessonDimLine(S, xAx[0] + 44, xAx[1], xAx[0] + 44, pt[1], FN_SHORT[(ctx.objs[st.plot] || {}).fn] || (ctx.objs[st.plot] || {}).fn || '', r);
      if (typeof S.pip === 'function') S.pip(pt[0], pt[1], 16, { c: 'c3', filled: false, seed: 6 });
      else S.circle(pt[0], pt[1], 16, { c: 'c3', w: 'mark', fill: null });
      const r2 = ease(seg(u, 0.52, 0.68)), yAx = P(0, rv);
      if (r2 > 0) S.line(pt[0], pt[1], lerp(pt[0], yAx[0], r2), pt[1], { c: 'c3', w: 'mark', dash: true });
      // the result sits by the y axis with >= 48 px clearance, backed by a borderless paper pill
      const left = av >= 0, at = [yAx[0] + (left ? -52 : 52), pt[1]];
      const dst = cellScr(ctx, st.out, i, j), fly = seg(u, 0.8, 0.95);
      const rvStr = fmt(rv), rvSz = fs * 1.3;
      const rvW = Math.max(rvSz * 0.9, rvStr.length * rvSz * 0.62), rvH = rvSz * 0.94;
      const atCenter = [at[0] + (left ? -rvW * 0.5 : rvW * 0.5), at[1]];
      if (r2 > 0 && (fly <= 0 || !dst)) {
        // V5 locked B + crayon tag: the result is a c3 pill by the y axis (no bare paper rect)
        S.g({ a: r2 * (dst ? 1 : 1 - seg(u, 0.85, 0.97)) }, () => {
          if (typeof S.tag === 'function' && typeof S.cell === 'function' && typeof S.pip === 'function') {
            S.tag(atCenter[0], atCenter[1], rvStr, { c: 'c3', size: Math.max(40, Math.round(rvSz * 0.8)), rot: 0, preserveCase: true });
          } else {
            // non-riso stage (pure-Node recorder): the pre-V5 opaque paper pill + label
            const px = 10, py = 4;
            S.poly([
              [atCenter[0] - rvW * 0.5 - px, atCenter[1] - rvH * 0.5 - py], [atCenter[0] + rvW * 0.5 + px, atCenter[1] - rvH * 0.5 - py],
              [atCenter[0] + rvW * 0.5 + px, atCenter[1] + rvH * 0.5 + py], [atCenter[0] - rvW * 0.5 - px, atCenter[1] + rvH * 0.5 + py],
            ], { c: 'paper', fc: 'paper', fill: 'solid', fillAlpha: 0.92, w: 0, sharp: true, wobble: 0, off: false, reg: true });
            S.label(at[0], at[1], rvStr, { font: 'num', size: rvSz, c: 'c3', anchor: left ? 'end' : 'start', preserveCase: true });
          }
        });
      }
      if (dst) flyTrail(S, atCenter, dst, fly, rvStr, 'c3', [rvSz, numSize(dst)], 90);
    },
    // every value drops into one line with its sign; the line merges into the total
    sum(S, st, p, ctx) {
      const { V, t } = ctx, op = st.op, A = V[op.of], vals = L.flat(A), k = vals.length, T = t - st.t0, rk = ctx.objs[st.out].of, R = V[rk];
      if (T >= st.dur) return;
      const { xs, size } = termSlots(k), y = WL.y, qa = symOf(ctx, op.of);
      const tm = k * CALC.sumPer, merge = seg(T, tm + 0.35, tm + 1.15), em = ease(merge), gone = 1 - seg(merge, 0.45, 0.85);
      for (let q = 0; q < k; q++) {
        const f = seg(T, q * CALC.sumPer, q * CALC.sumPer + 0.7);
        if (f <= 0) continue;
        const [i, j] = flatIdx(A, q);
        if (f < 1) { numOnLine(S, srcScr(ctx, op.of, i, j), [xs[q], y], f, fmt(vals[q]), qa.c || 'ink', 1, size); continue; }
        if (gone > 0.01) S.label(lerp(xs[q], xs[k], em), y, q > 0 && merge <= 0 ? absS(vals[q]) : fmt(vals[q]), { font: 'num', size, c: qa.c || 'ink', a: gone, preserveCase: true });
        if (q > 0 && merge <= 0) S.math((xs[q] + xs[q - 1]) / 2, y, opOf(vals[q]), { size: 66 });
        const la = 1 - seg(merge, 0, 0.3);
        if (la > 0.01) S.math(xs[q], y + WL.symDy, symCell(ctx, op.of, A, i, j), { size: WL.sym, a: la });
      }
      const ea = seg(T, tm, tm + 0.3) * (1 - seg(merge, 0, 0.4));
      if (ea > 0.01) S.math((xs[k - 1] + xs[k]) / 2, y, '=', { size: 66, a: ea });
      landResult(S, st, ctx, [xs[k], y], T, [tm + 0.75, tm + 1.15, tm + 1.6, tm + 2.4], R[0][0], 0, 0, symCell(ctx, rk, R, 0, 0), size * 1.15);
    },
    dot(S, st, p, ctx) { dotLine(S, st, ctx); },
    rows(S, st, p, ctx) { dotLine(S, st, ctx); },
    // the part lifts out of the whole: each value flies from its place in the source into the new object
    pick(S, st, p, ctx) {
      const { V, t } = ctx, op = st.op, T = t - st.t0, R = V[ctx.objs[st.out].of], qa = symOf(ctx, op.of);
      st.cells.forEach(([i, j], q) => {
        const f = seg(T, q * CALC.pickPer, q * CALC.pickPer + CALC.pickFly);
        if (f <= 0 || f >= 1) return;
        const [si, sj] = pickSrc(op, i, j), from = srcScr(ctx, op.of, si, sj), to = cellScr(ctx, st.out, i, j);
        if (from && to) flyTrail(S, from, to, f, fmt(R[i][j]), qa.c || 'ink', [numSize(from), numSize(to)], 60, true);
      });
    },
  };
  // a dot product on the line: pair by pair the products pop (their factors small above), then add up
  function dotLine(S, st, ctx) {
    const ct = cellTime(st, ctx.t);
    if (!ct || ct.u >= 1) return;
    const { V } = ctx, op = st.op, [i, j] = st.cells[ct.q], T = ct.T, d = st.dk[ct.q], per = st.per[ct.q], kk = st.kk, y = WL.y;
    const rowsOf = st.style === 'rows', row = V['_rows:' + op.out][rowsOf ? i : 0], rk = ctx.objs[st.out].of;
    const aKey = rowsOf ? op.W : op.a, bKey = rowsOf ? op.x : op.b, Av = V[aKey], Bf = L.flat(V[bKey]), qa = symOf(ctx, aKey), qb = symOf(ctx, bKey);
    const { xs, size } = termSlots(kk), tm = kk * per, merge = seg(T, tm + 0.2, tm + 0.9), em = ease(merge), gone = 1 - seg(merge, 0.45, 0.85);
    for (let q = 0; q < kk; q++) {
      const pop = seg(T, q * per + per * 0.35, q * per + per * 0.75);
      if (pop <= 0 || gone <= 0.01) continue;
      const av = rowsOf ? Av[i][q] : L.flat(Av)[q], bv = Bf[q];
      S.g({ x: lerp(xs[q], xs[kk], em), y, scale: 1 + 0.3 * Math.exp(-Math.max(0, T - q * per - per * 0.35) * 8), a: pop * gone }, () => {
        S.label(0, 0, q > 0 && merge <= 0 ? absS(row.terms[q]) : fmt(row.terms[q]), { font: 'num', size, c: 'ink', preserveCase: true });
        S.math(0, WL.symDy, `${tex(qa.c, fmt(av))}\\cdot${tex(qb.c, fmt(bv))}`, { size: Math.max(36, Math.min(46, size * 0.55)), a: 1 - seg(merge, 0, 0.2) });
      });
      if (q > 0 && merge <= 0) S.math((xs[q] + xs[q - 1]) / 2, y, opOf(row.terms[q]), { size: 62, a: pop });
    }
    const ea = seg(T, tm, tm + 0.3) * (1 - seg(merge, 0, 0.4));
    if (ea > 0.01) S.math((xs[kk - 1] + xs[kk]) / 2, y, '=', { size: 62, a: ea });
    landResult(S, st, ctx, [xs[kk], y], T, [tm + 0.6, tm + 1.0, tm + 1.05, d * 0.92], row.sum, i, j, symCell(ctx, rk, V[rk], i, j), size * 1.15);
  }
  FOVER.calc = function (S, st, p, ctx) { const f = CALCDRAW[st.style]; if (f) f(S, st, p, ctx); };

  // which cells glow while a calc runs: the inputs of the running cell (broadcast for a scalar), the pair of a dot
  function calcLit(ctx, st, out) {
    const { t, V } = ctx, op = st.op;
    // several cells can glow at once (values in flight overlap): keep the brightest
    const set = (key, f) => { if (typeof key !== 'string') return; const id = objFor(ctx, key); if (!id) return; const g = out[id]; out[id] = g ? (ii, jj) => Math.max(g(ii, jj), f(ii, jj)) : f; };
    const hit = (ii, jj, i, j) => ii === i && (jj || 0) === j;
    const T = t - st.t0;
    if (st.style === 'sum') {
      const A = V[op.of], q = Math.floor(T / CALC.sumPer);
      if (q >= 0 && q < L.flat(A).length) { const [i, j] = flatIdx(A, q), k = bell(T / CALC.sumPer - q); set(op.of, (ii, jj) => (hit(ii, jj, i, j) ? k : 0)); }
      return;
    }
    if (st.style === 'pick') {
      st.cells.forEach(([i, j], q) => {
        const f = seg(T, q * CALC.pickPer, q * CALC.pickPer + CALC.pickFly);
        if (f > 0 && f < 1) { const [si, sj] = pickSrc(op, i, j), k = bell(f); set(op.of, (ii, jj) => (hit(ii, jj, si, sj) ? k : 0)); }
      });
      return;
    }
    const ct = cellTime(st, t);
    if (!ct || ct.u >= 1) return;
    const [i, j] = st.cells[ct.q];
    if (st.style === 'rows' || st.style === 'dot') {
      const per = st.per[ct.q], q = Math.floor(ct.T / per);
      if (q < st.kk) {
        const k = bell(ct.T / per - q), aKey = st.style === 'rows' ? op.W : op.a, bKey = st.style === 'rows' ? op.x : op.b;
        const [ai, aj] = st.style === 'rows' ? [i, q] : flatIdx(V[aKey], q), [bi, bj] = flatIdx(V[bKey], q);
        set(aKey, (ii, jj) => (hit(ii, jj, ai, aj) ? k : 0));
        set(bKey, (ii, jj) => (hit(ii, jj, bi, bj) ? k : 0));
      }
      return;
    }
    const k = bell(seg(ct.u, 0, 0.62));
    for (const key of op.fn === 'map' ? [op.of] : [op.a, op.b]) {
      if (typeof key !== 'string') continue;
      const [bi, bj] = bcastIdx(V[key], i, j);
      set(key, (ii, jj) => (hit(ii, jj, bi, bj) ? k : 0));
    }
  }

  // ---------- parts: focus on a row / column / cell / bar; compose any objects into a stage line ----------
  const partHas = (part, i, j) => !part || (part.row != null ? i === part.row : part.col != null ? j === part.col : part.cell ? i === part.cell[0] && j === part.cell[1] : true);
  const partName = (part, o) => (part.row != null ? `${o && o.kind === 'bars' ? 'bar' : 'row'} ${part.row + 1}` : part.col != null ? `col ${part.col + 1}` : part.cell ? `cell ${part.cell[0] + 1},${part.cell[1] + 1}` : '');
  // a part of an object, in camera-world units
  function partRect(o, V, p, part) {
    if (o.kind === 'bars') {
      const v = L.flat(V[o.of]), G = barsGeo(o, v);
      if (!part || part.row == null) return { x0: p.x + p.s * (-G.w / 2 - 30), x1: p.x + p.s * (G.w / 2 + 30), y0: p.y + p.s * (-G.H / 2 - 80), y1: p.y + p.s * (G.H / 2 + 80) };
      const i = part.row, top = G.base - Math.max(0, G.h(v[i])), bot = G.base - Math.min(0, G.h(v[i]));
      return { x0: p.x + p.s * (G.x(i) - G.bw / 2 - 30), x1: p.x + p.s * (G.x(i) + G.bw / 2 + 30), y0: p.y + p.s * (Math.min(top, G.base - 60) - 80), y1: p.y + p.s * (bot + 80) };
    }
    if (o.kind !== 'tensor') { const b = boxFor(o, V, p.mode, p); return { x0: p.x - b.l * p.s, x1: p.x + b.r * p.s, y0: p.y - b.t * p.s, y1: p.y + b.b * p.s }; }
    const G = tensorGeo(o, V[o.of]);
    let i0 = 0, i1 = G.n - 1, j0 = 0, j1 = G.m - 1;
    if (part && part.row != null) i0 = i1 = part.row;
    if (part && part.col != null) j0 = j1 = part.col;
    if (part && part.cell) { i0 = i1 = part.cell[0]; j0 = j1 = part.cell[1]; }
    const a = G.cell(i0, j0), b = G.cell(i1, j1);
    return { x0: p.x + p.s * (a[0] - G.tw / 2), x1: p.x + p.s * (b[0] + G.tw / 2), y0: p.y + p.s * (a[1] - G.th / 2), y1: p.y + p.s * (b[1] + G.th / 2) };
  }
  // focus framing: the zoom stays in [min, 1.8]; the object with its labels fits FOC.w x (1080 - top - bot);
  // nothing climbs into the crumb band (top) or past the bottom / side margins
  const FOC = { min: 1.15, w: 1640, top: 190, bot: 70, botQ: 190, side: 80 };
  function labelRect(o, V, p) {
    const r = partRect(o, V, p, null);
    if (o.kind === 'bars') return { x0: r.x0 - 170 * p.s, x1: r.x1, y0: r.y0 - 70 * p.s, y1: r.y1 };
    if (o.kind !== 'tensor') return r;
    // the symbol sits left of the bracket: one letter fits in 150; a wider one (w_2, \hat y_1) needs more
    const lb = LAB[p.mode] || LAB.hero, left = Math.max(150, 30 + texEm(o.sym) * (lb.sym || 0));
    return { x0: r.x0 - left * p.s, x1: r.x1 + 120 * p.s, y0: r.y0 - 120 * p.s, y1: r.y1 + 110 * p.s };
  }
  // rough width of a short TeX symbol in em: letters 0.75, sub/superscript letters 0.5, commands and braces 0
  function texEm(t) {
    const str = String(t || '').replace(/\\(mathbf|mathrm|boldsymbol|bm|hat|tilde|bar|vec|c[a-d](?![a-z])|,|;|!)/g, '').replace(/\\[a-zA-Z]+/g, 'a');
    let em = 0, sub = 0, depth = 0;
    for (const ch of str) {
      if (ch === '_' || ch === '^') { sub = 1; continue; }
      if (ch === '{') { depth++; continue; }
      if (ch === '}') { depth--; if (depth <= 0) { sub = 0; depth = 0; } continue; }
      if (ch === ' ') continue;
      em += sub ? 0.5 : 0.75;
      if (sub && depth === 0) sub = 0;
    }
    return em;
  }
  // the soft glow behind the focused part (the same light as a focused object, a little stronger)
  function partGlow(S, ctx) {
    const f = ctx.focus, o = ctx.objs[f.id], p = ctx.pose[f.id], r = partRect(o, ctx.V, p, f.part), c = o.c && o.c !== 'ink' ? o.c : 'c3';
    softGlow(S, { x: r.x0 - 16, y: r.y0 - 16, w: r.x1 - r.x0 + 32, h: r.y1 - r.y0 + 32, r: 22 }, c, f.k * p.a, (ctx.dark ? FOCUS.night : FOCUS.day) * 2);
  }
  // V5: the filter-free C1 glow ladder (S.focusGlow) round a box; lesson films own their fades (S.focus dim 1 per
  // frame), so the glow never dims the rest. Mock stages without focusGlow get the old soft ellipse wash.
  function softGlow(S, b, c, k, per) {
    if (!(k > 0.01) || !b || !(b.w > 0 && b.h > 0)) return;
    if (typeof S.focusGlow === 'function') { S.focusGlow({ x: b.x, y: b.y, w: b.w, h: b.h, r: b.r }, { tok: c, live: Math.min(1, k) }); return; }
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, rx = b.w / 2 + 50, ry = b.h / 2 + 40;
    [1, 0.85, 0.7, 0.55].forEach((f) => S.path(Array.from({ length: 64 }, (_, q) => { const t = (q / 64) * Math.PI * 2; return [cx + rx * f * Math.cos(t), cy + ry * f * Math.sin(t)]; }),
      { closed: true, c, fc: c, fill: 'solid', w: 0, off: false, a: per * k }));
  }
  function shareTopOf(ids, objs, V, P) {
    const top = Math.max(...ids.map((id) => tensorTopOf(objs[id], V[objs[id].of], P[id].mode)));
    const bot = Math.max(...ids.map((id) => tensorGeo(objs[id], V[objs[id].of]).by));
    ids.forEach((id) => { P[id].rowTop = top; P[id].rowBot = bot; });
  }
  // STAGE: any objects and operators in a line ('|' starts a new line). Items: 'id', '+', '×', '=', '/', '->',
  // or {id, s, a, focus} to show one object smaller, fainter or lit. One scale for all lines; text never under the floor.
  const OPTEX = { '*': '\\cdot', '·': '\\cdot', '×': '\\times', x: '\\times', '/': '\\div', '÷': '\\div', '->': '\\to', '→': '\\to', '−': '-' };
  function stageLayout(sh, objs, V, P, line) {
    const o = sh.opts || {}, OPW = 120, GAP = 56, X0 = 140, X1 = 1780, FLOOR = 0.54;
    const lines = [[]];
    for (const it of sh.items) { if (it === '|') lines.push([]); else lines[lines.length - 1].push(it); }
    // an item with its own `s` is drawn at exactly that size (context); the others share one scale that fits
    const ent = lines.map((ln) => ln.map((it) => {
      const isO = it && typeof it === 'object', id = isO ? it.id : it;
      if (!objs[id]) return { op: OPTEX[it] || String(it) };
      const fixed = isO && it.s ? it.s : null;
      if (fixed != null && fixed < FLOOR) throw new Error(`lesson: stage item "${id}" has s ${fixed}, under the text floor (${FLOOR}): use s >= ${FLOOR}`);
      return { id, fixed, a: isO && it.a != null ? it.a : 1, f: isO && it.focus ? 1 : 0, bx: boxFor(objs[id], V, 'hero') };
    }));
    const sc = (e, s) => (e.fixed != null ? e.fixed : s);
    let s = o.s || 1;
    for (const ln of ent) {
      const relW = ln.reduce((w, e) => w + (e.op || e.fixed != null ? 0 : e.bx.l + e.bx.r), 0);
      const fixW = ln.reduce((w, e) => w + (e.op ? OPW : e.fixed != null ? (e.bx.l + e.bx.r) * e.fixed : 0), 0) + GAP * (ln.length - 1);
      if (relW > 0) s = Math.min(s, (X1 - X0 - fixW) / relW);
    }
    const hOf = (ln, s) => ln.reduce((h, e) => (e.op ? h : { t: Math.max(h.t, e.bx.t * sc(e, s)), b: Math.max(h.b, e.bx.b * sc(e, s)) }), { t: 60, b: 60 });
    const room = line ? 540 : 760;
    const Hof = (s) => ent.map((ln) => hOf(ln, s)).reduce((q, h) => q + h.t + h.b, 0) + 60 * (ent.length - 1);
    for (let k = 0; k < 8 && Hof(s) > room; k++) s *= Math.max(0.8, room / Hof(s));
    // nothing may fall under the 34 px text floor; small items draw compact (no index notation, larger name)
    for (const ln of ent) for (const e of ln) if (!e.op && sc(e, s) < FLOOR) throw new Error(`lesson: stage item "${e.id}" would be drawn at scale ${sc(e, s).toFixed(2)}, under the text floor: break the stage into lines with '|', show fewer objects, or give context items a fixed s`);
    const hs = ent.map((ln) => hOf(ln, s)), H = Hof(s);
    const yc = o.y || (line ? 470 : 580), ops = [];
    let top = yc - H / 2, first = null;
    ent.forEach((ln, li) => {
      const y = top + hs[li].t, w = ln.reduce((q, e) => q + (e.op ? OPW : (e.bx.l + e.bx.r) * sc(e, s)), 0) + GAP * (ln.length - 1);
      let x = 960 - w / 2;
      const ts = [];
      for (const e of ln) {
        if (e.op) { ops.push({ x: x + OPW / 2, y, tex: e.op, size: 84, a: 1 }); x += OPW + GAP; continue; }
        const k = sc(e, s), mode = k < 0.8 ? 'compact' : 'hero';
        P[e.id] = { x: x + e.bx.l * k, y, s: k, a: e.a, f: e.f, mode };
        if (objs[e.id].kind === 'tensor' && mode === 'hero') ts.push(e.id);
        first = first || e.id;
        x += (e.bx.l + e.bx.r) * k + GAP;
      }
      if (ts.length > 1) shareTopOf(ts, objs, V, P);
      top += hs[li].t + hs[li].b + 60;
    });
    return { ops, first, dock: o.dock };
  }

  Ink.lessonCutFrame = cutFrame;
  Ink.lessonInternals = { compileFilm, compile, P, DUR, HOLDS, solveLayout, boxOf, calcPlan, stageLayout, CALC, ABLOCK, workGeo, closeDot, FOVER, qNow, qMark, cloudPts, cutFrame, QDRAW, CALCDRAW };
})(typeof window !== 'undefined' ? window : globalThis);
