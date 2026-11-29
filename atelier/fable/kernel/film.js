/* Fable films — film > scene > shot > beat > part. See FILM.md (authors) and ROUND3.md §1, §2 (laws, contract).
 *
 *   Fable.film({ id, name, theme?, voice?, speed?, seed?, furniture?, shots: [shot] })
 *   shot = { id, scene?, draw(S, c), min?, card?, allow?, furniture?,
 *            beats: [{ say, show, hide, focus, cam, set, pause, allow }] }
 *        | { ..., say, show?, hide?, focus?, cam?, set?, pause? }          (shorthand: one beat)
 *
 *   Fable.filmShot(filmId, index | shotId, themeId, mount, { p | t | beat, settle, still, draft, lint, durations })
 *     -> { S, issues, allowed, warnings, words, dur, i, n, p, t, beat, nb, shot, box, top, topLit, camZ, run }
 *   Fable.filmBeatLint(filmId, which, m, themeId, { durations })   lint of beat m (0-based) at its settled end
 *   Fable.filmLint(filmId, which, themeId, { durations })          every beat of a shot, merged
 *   Fable.filmInfo(filmId, durations) -> { ..., total, shots: [{ i, id, scene, run, start, dur, beats: [...] }] }
 *   durations = { '<shotId>.<beat 1-based>': audio seconds }   (written by tools/voice.mjs)
 *
 * Scene state (visible parts and their reveal times, focus, camera, set numbers) is a pure function of the
 * beats of the scene up to time t: it is replayed every frame, so any frame renders alone (parallel workers).
 * A scene = consecutive shots with the same `scene` (a shot without one is its own scene).
 *
 * Stable ink: the stage seed comes from the film id; the shot body runs in seed scope "scene:<scene or id>";
 * each c.part has scope ".../part:<name>"; each c.show block its own scope. Hidden parts shift no seeds.
 */
(function () {
  'use strict';
  var F = window.Fable;
  F.films = F.films || {};
  var TIMING = { wps: 2.4, est: 0.5, gap: 0.3, hold: 0.6, min: 2.5 };
  var EASE = { fade: 0.4, dur: 0.6, focus: 0.6, cam: 1.2, set: 1.4 };
  F.filmTiming = TIMING;
  F.filmEaseTimes = EASE;
  F.filmLead = 0;                       /* each beat's voice starts at the beat start */
  F.filmFps = 30;
  var LIMIT = { words: 6, cardWords: 5, floor: 40, dx: 170, dy: 120, hFrac: 0.45, wFrac: 0.45, say: 16,
    topVisible: 5, topLit: 2, lean: 1.3, zMin: 1, zMax: 3, dim: 0.3 };
  F.filmLimits = LIMIT;
  var BEAT_KEYS = ['say', 'show', 'hide', 'focus', 'cam', 'set', 'pause', 'allow'];
  var SHORT_KEYS = ['say', 'show', 'hide', 'focus', 'cam', 'set', 'pause'];
  var CX = 960, CY = 540;

  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k) && o[k] !== undefined; }
  F.filmEase = function (t) { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var ease = F.filmEase;
  F.sayWords = function (say) { var s = String(say || '').trim(); return s ? s.split(/\s+/).length : 0; };
  F.screenWords = function (str) {
    return String(str || '').split(/\s+/).filter(function (w) { var m = w.match(/\p{L}/gu); return m && m.length >= 2; });
  };
  /* part name n is named by key k when n === k or n starts with k + ':' */
  function matches(n, k) { return n === k || n.lastIndexOf(k + ':', 0) === 0; }
  function matchesAny(n, keys) { for (var i = 0; i < keys.length; i++) if (matches(n, keys[i])) return true; return false; }
  F.filmMatches = matches;
  function topOf(n) { var k = n.indexOf(':'); return k < 0 ? n : n.slice(0, k); }

  /* ------------------------------------------------------------------ normalise a film */
  function keyList(v, where, field) {
    if (v == null) return null;
    var a = Array.isArray(v) ? v : [v];
    a.forEach(function (k) { if (typeof k !== 'string' || !k) throw new Error(where + ': ' + field + ' takes a part name or a list of names'); });
    return a.slice();
  }
  function normCam(v, where) {
    if (v === 'wide') return { wide: true };
    if (!v || typeof v !== 'object' || v.on == null) throw new Error(where + ": cam must be 'wide' or { on, fit | z }");
    var on = v.on, o = { fit: v.fit != null ? +v.fit : null, z: v.z != null ? +v.z : null };
    if (Array.isArray(on) && on.length === 2 && typeof on[0] === 'number' && typeof on[1] === 'number') o.point = [on[0], on[1]];
    else o.keys = keyList(on, where, 'cam.on');
    return o;
  }
  function normSet(v, where) {
    if (!v || typeof v !== 'object') throw new Error(where + ': set must be an object { name: value }');
    var over = v.over != null ? +v.over : EASE.set, out = [];
    Object.keys(v).forEach(function (k) {
      if (k === 'over') return;
      var x = v[k];
      if (x && typeof x === 'object') out.push({ key: k, to: +x.to, over: x.over != null ? +x.over : over });
      else out.push({ key: k, to: +x, over: over });
      if (!isFinite(out[out.length - 1].to)) throw new Error(where + ': set.' + k + ' is not a number');
    });
    return out;
  }
  function normBeat(b, where) {
    Object.keys(b).forEach(function (k) {
      if (BEAT_KEYS.indexOf(k) < 0) throw new Error(where + ': unknown beat field "' + k + '" (fields: ' + BEAT_KEYS.join(', ') + ')');
    });
    return {
      say: String(b.say == null ? '' : b.say).trim(),
      show: keyList(b.show, where, 'show') || [], hide: keyList(b.hide, where, 'hide') || [],
      hasFocus: has(b, 'focus') || b.focus === null, focus: keyList(b.focus, where, 'focus'),
      cam: b.cam == null ? null : normCam(b.cam, where),
      set: b.set == null ? [] : normSet(b.set, where),
      pause: Math.max(0, +b.pause || 0), allow: b.allow || []
    };
  }

  F.film = function (def) {
    if (!def || !def.id) throw new Error('Fable.film: needs an id');
    if (!def.shots || !def.shots.length) throw new Error('Fable.film "' + def.id + '": needs shots');
    var seen = {};
    def.shots.forEach(function (sh, i) {
      if (!sh || typeof sh.draw !== 'function') throw new Error('Fable.film "' + def.id + '": shot ' + (i + 1) + ' needs draw(S, c)');
      if (sh.id == null) sh.id = 's' + (i + 1);
      sh.id = String(sh.id);
      if (!/^[\w-]+$/.test(sh.id)) throw new Error('Fable.film "' + def.id + '": shot id "' + sh.id + '" must be letters, digits, - or _');
      if (seen[sh.id]) throw new Error('Fable.film "' + def.id + '": two shots have id "' + sh.id + '"');
      seen[sh.id] = true;
      var where = 'Fable.film "' + def.id + '" shot "' + sh.id + '"';
      if (sh.beats != null) {
        if (!Array.isArray(sh.beats) || !sh.beats.length) throw new Error(where + ': beats must be a non-empty list');
        SHORT_KEYS.forEach(function (k) {
          if (has(sh, k) || (k === 'focus' && sh.focus === null)) throw new Error(where + ': has both beats and shot-level "' + k + '"; put it in a beat');
        });
        sh._beats = sh.beats.map(function (b, m) { return normBeat(b || {}, where + ' beat ' + (m + 1)); });
      } else {
        var one = {};
        SHORT_KEYS.forEach(function (k) { if (has(sh, k) || (k === 'focus' && sh.focus === null)) one[k] = sh[k]; });
        sh._beats = [normBeat(one, where)];
      }
    });
    def.name = def.name || def.id;
    F.films[def.id] = def;
    return def;
  };
  F.filmSeed = function (L) { return L.seed != null ? L.seed : (F.hash('film:' + L.id) % 1000003) || 1; };
  F.filmIndex = function (L, which) {
    var n = L.shots.length;
    if (typeof which === 'number' || (typeof which === 'string' && /^\d+$/.test(which))) {
      var k = Math.round(+which);
      if (!(k >= 0 && k < n)) throw new Error('Fable: film "' + L.id + '" has no shot index ' + which + ' (0..' + (n - 1) + ')');
      return k;
    }
    for (var i = 0; i < n; i++) if (L.shots[i].id === String(which)) return i;
    throw new Error('Fable: film "' + L.id + '" has no shot "' + which + '"');
  };
  F.filmBeatKey = function (shotId, m) { return shotId + '.' + (m + 1); };

  /* ------------------------------------------------------------------ timeline (cached per durations object) */
  var TLC = { L: null, durs: null, tl: null };
  function timeline(L, durs) {
    durs = durs || {};
    if (TLC.L === L && TLC.durs === durs) return TLC.tl;
    var at = 0, shots = [], runs = [];
    L.shots.forEach(function (sh, i) {
      var t = 0;
      var beats = sh._beats.map(function (b, m) {
        var key = F.filmBeatKey(sh.id, m), a = durs[key];
        a = a != null && isFinite(a) && +a > 0 ? +a : null;
        var words = F.sayWords(b.say), d = (a != null ? a + TIMING.gap : words / TIMING.wps + TIMING.est) + b.pause;
        var o = { m: m, key: key, say: b.say, words: words, audio: a, start: t, dur: d, b: b };
        t += d;
        return o;
      });
      var dur = Math.max(sh.min || TIMING.min, t + TIMING.hold);
      var name = sh.scene || null, last = runs[runs.length - 1];
      if (!(name && last && last.name === name)) { last = { k: runs.length, name: name, scope: 'scene:' + (name || sh.id), shots: [], ev: [], legacy: true, len: 0 }; runs.push(last); }
      var s = { i: i, id: sh.id, scene: name, run: last.k, off: last.len, start: at, dur: dur, hold: dur - t, beats: beats };
      last.shots.push(i); last.len += dur;
      beats.forEach(function (bt) {
        var b = bt.b, te = s.off + bt.start, base = { t: te, i: i, m: bt.m };
        if (b.hide.length) last.ev.push(Object.assign({ kind: 'hide', keys: b.hide }, base));
        if (b.show.length) last.ev.push(Object.assign({ kind: 'show', keys: b.show }, base));
        if (b.hasFocus) last.ev.push(Object.assign({ kind: 'focus', keys: b.focus }, base));
        if (b.cam) last.ev.push(Object.assign({ kind: 'cam', cam: b.cam }, base));
        b.set.forEach(function (x) { last.ev.push(Object.assign({ kind: 'set', key: x.key, to: x.to, over: x.over }, base)); });
        if (b.hide.length || b.show.length || (b.hasFocus && b.focus)) last.legacy = false;
      });
      shots.push(s);
      at += dur;
    });
    var tl = { shots: shots, runs: runs, total: at, sig: JSON.stringify(durs) };
    TLC = { L: L, durs: durs, tl: tl };
    return tl;
  }
  F.filmTimeline = function (filmId, durations) { return timeline(film(filmId), durations); };
  function film(id) { var L = F.films[id]; if (!L) throw new Error('Fable: no film "' + id + '"'); return L; }

  F.filmInfo = function (filmId, durations) {
    var L = film(filmId), tl = timeline(L, durations);
    var shots = tl.shots.map(function (s) {
      var sh = L.shots[s.i];
      return { i: s.i, id: s.id, scene: s.scene, run: s.run, card: !!sh.card, allow: sh.allow || [], min: sh.min || null,
        say: s.beats.map(function (b) { return b.say; }).join(' '), sayWords: s.beats.reduce(function (a, b) { return a + b.words; }, 0),
        start: s.start, dur: s.dur, hold: s.hold, nb: s.beats.length,
        beats: s.beats.map(function (b) {
          return { m: b.m, key: b.key, say: b.say, words: b.words, audio: b.audio, start: b.start, abs: s.start + b.start, dur: b.dur,
            pause: b.b.pause, show: b.b.show, hide: b.b.hide, focus: b.b.hasFocus ? b.b.focus : undefined, cam: b.b.cam, set: b.b.set, allow: b.b.allow };
        }) };
    });
    return { id: L.id, name: L.name, theme: L.theme || null, voice: L.voice || null, speed: L.speed || null, n: shots.length,
      nbeats: shots.reduce(function (a, s) { return a + s.nb; }, 0), total: tl.total, timing: TIMING, shots: shots };
  };

  /* ------------------------------------------------------------------ eased tracks */
  /* value at T of a number (or array) that starts at init and eases to each change's `to` from its t over its dur */
  function lerpV(a, b, k) { return Array.isArray(a) ? a.map(function (v, j) { return v + (b[j] - v) * k; }) : a + (b - a) * k; }
  function track(init, changes, T, settle) {
    var from = init, to = init, t0 = -1e9, d = 1;
    for (var j = 0; j < changes.length; j++) {
      var c = changes[j], cur = settle ? to : lerpV(from, to, ease((c.t - t0) / d));
      from = cur; to = c.to; t0 = c.t; d = Math.max(1e-6, c.dur);
    }
    return settle ? to : lerpV(from, to, ease((T - t0) / d));
  }

  /* the scene state at (shot i, time T in the shot); upto = beat index for a settled beat still */
  function stateOf(L, Th, tl, i, T, upto, settle, noCam) {
    var s = tl.shots[i], run = tl.runs[s.run], Trun = s.off + T;
    var evs = run.ev.filter(upto != null ? function (e) { return e.i < i || (e.i === i && e.m <= upto); } : function (e) { return e.t <= Trun + 1e-9; });
    var focus = null, hasFocusEv = false;
    evs.forEach(function (e) { if (e.kind === 'focus') { focus = e.keys; hasFocusEv = true; } });
    var dim = Th.film && Th.film.dim != null ? +Th.film.dim : LIMIT.dim;
    var st = { run: run, shot: s, T: T, Trun: Trun, evs: evs, settle: settle, focus: focus, dim: dim, warnings: [] };
    st.vis = function (name) {
      if (run.legacy) return { vis: true, revealT: -1e9, hideT: null };
      var vis = false, revealT = null, hideT = null;
      for (var k = 0; k < evs.length; k++) {
        var e = evs[k];
        if (e.kind === 'hide' && matchesAny(name, e.keys)) { if (vis) { vis = false; hideT = e.t; } }
        else if ((e.kind === 'show' || (e.kind === 'focus' && e.keys)) && matchesAny(name, e.keys)) { if (!vis) { vis = true; revealT = e.t; hideT = null; } }
      }
      return { vis: vis, revealT: revealT, hideT: hideT };
    };
    st.litTarget = function (name) { return !focus || matchesAny(name, focus) ? 1 : 0; };
    st.lit = function (name) {
      var ch = [];
      evs.forEach(function (e) { if (e.kind === 'focus') ch.push({ t: e.t, to: !e.keys || matchesAny(name, e.keys) ? 1 : 0, dur: EASE.focus }); });
      return track(1, ch, Trun, settle);
    };
    st.v = function (key, init) {
      var ch = [];
      evs.forEach(function (e) { if (e.kind === 'set' && e.key === key) ch.push({ t: e.t, to: e.to, dur: e.over }); });
      return track(+init, ch, Trun, settle);
    };
    /* camera: targets resolved from part boxes measured at each cam beat's settled state */
    var ch = [], prev = [CX, CY, 1];
    evs.forEach(function (e) {
      if (e.kind !== 'cam' || noCam) return;
      var c = e.cam, tgt;
      if (c.wide) tgt = [CX, CY, 1];
      else if (c.point) tgt = [c.point[0], c.point[1], c.z != null ? clamp(c.z, LIMIT.zMin, LIMIT.zMax) : prev[2]];
      else {
        var boxes = measure(L, Th, tl, e.i, e.m), bb = null;
        Object.keys(boxes).forEach(function (n) { if (boxes[n] && matchesAny(n, c.keys)) bb = union(bb, boxes[n]); });
        if (!bb) { st.warnings.push({ rule: 'camMissing', on: c.keys.join(','), note: 'no drawn part has that name' }); tgt = prev; }
        else {
          var z = c.z != null ? c.z : Math.min((c.fit || 0.6) * F.W / Math.max(1, bb.w), (c.fit || 0.6) * F.H / Math.max(1, bb.h));
          tgt = [bb.x + bb.w / 2, bb.y + bb.h / 2, clamp(z, LIMIT.zMin, LIMIT.zMax)];
        }
      }
      ch.push({ t: e.t, to: tgt, dur: EASE.cam }); prev = tgt;
    });
    var cam = track([CX, CY, 1], ch, Trun, settle);
    st.cam = { x: cam[0], y: cam[1], z: cam[2], target: prev };
    return st;
  }
  function union(a, b) {
    if (!a) return b; if (!b) return a;
    var x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), r = Math.max(a.x + a.w, b.x + b.w), bt = Math.max(a.y + a.h, b.y + b.h);
    return F.geo.box(x, y, r - x, bt - y);
  }

  /* part boxes of shot i at the settled end of beat m (every part drawn, q = 1); cached per page */
  var BOXES = {};
  function measure(L, Th, tl, i, m) {
    var key = L.id + '|' + Th.id + '|' + tl.sig + '|' + i + '|' + m;
    if (BOXES[key]) return BOXES[key];
    var s = tl.shots[i], b = s.beats[m], T = m === s.beats.length - 1 ? s.dur : b.start + b.dur;
    var r = render(L, Th, tl, i, { T: T, upto: m, settle: true, measure: true });
    var out = {};
    r.rec.parts.forEach(function (p) { out[p.name] = union(out[p.name] || null, p.box); });
    BOXES[key] = out;
    return out;
  }

  /* ------------------------------------------------------------------ c */
  function makeC(S, L, sh, s, st, o, rec) {
    var T = o.T, dur = s.dur, p = clamp(T / dur, 0, 1), settle = !!o.settle, measureMode = !!o.measure;
    var bi = o.upto != null ? o.upto : 0;
    if (o.upto == null) for (var k = 0; k < s.beats.length; k++) if (s.beats[k].start <= T + 1e-9) bi = k;
    var bt = s.beats[bi];
    var c = { p: p, t: T, dur: dur, i: s.i, n: L.shots.length, still: !!o.still, draft: !!o.draft, id: sh.id,
      beat: bi, nb: s.beats.length, bp: o.upto != null ? 1 : clamp((T - bt.start) / bt.dur, 0, 1), say: bt.say };
    var scope = st.run.scope, curScope = scope, path = [], counters = [0], wipes = 0, inPart = null;
    c.at = function (a, b) {
      a = a == null ? 0 : a; b = b == null ? 1 : b;
      var u = b > a ? (p - a) / (b - a) : (p >= a ? 1 : 0);
      return ease(u);
    };
    c.mix = function (v0, v1, a, b) { return lerpV(v0, v1, c.at(a, b)); };
    c.count = function (v0, v1, a, b, digits) {
      var v = c.mix(v0, v1, a, b);
      if (Math.abs(v) < 1e-9) v = 0;
      return F.kit && F.kit.fmt ? F.kit.fmt(v, digits) : v.toFixed(digits == null ? 2 : digits).replace('-', '−');
    };
    c.dim = function (alpha, fn) {
      S.push({ alpha: alpha, cls: 'dim' });
      try { return fn(S, c); } finally { S.pop(); }
    };
    c.show = function (a, b, fn, so) {
      so = so || {};
      var lvl = counters.length - 1; counters[lvl]++;
      var key = so.seed != null ? 'seed:' + so.seed : path.concat(counters[lvl]).join('.');
      if (p < a) return null;                       /* not yet: nothing drawn, no seed used outside this scope */
      var k = c.at(a, b), wipe = k < 1 ? (so.wipe || null) : null;
      var g = S.push({ cls: 'show', alpha: !wipe && k < 1 ? +k.toFixed(3) : null });
      var restore = S.seedScope(curScope + '/show:' + key), stop = wipe && !so.box ? S.track() : null, out, bb = null;
      path.push(key); counters.push(0);
      try { out = fn(S, c); }
      finally { counters.pop(); path.pop(); restore(); if (stop) bb = stop(); S.pop(); }
      if (wipe) clip(g, so.box || bb, k, wipe);
      return out;
    };
    c.v = function (key, init) { return st.v(key, init); };
    c.since = function (name) {
      var v = st.vis(name);
      if (!v.vis) return -1;
      return settle ? 1e6 : st.Trun - v.revealT;
    };
    /* c.part(name, fn(q, S, c), { wipe, dur }) */
    c.part = function (name, fn, po) {
      name = String(name);
      if (inPart) throw new Error('c.part("' + name + '") is inside c.part("' + inPart + '"): declare parts side by side; name a child "' + inPart + ':x"');
      po = po || {};
      var dur = po.dur != null ? +po.dur : EASE.dur, alpha = 1, q = 1, wipeK = 1, litT = 1, vis = true;
      if (!measureMode) {
        var v = st.vis(name), a;
        if (v.vis) {
          var since = st.Trun - v.revealT;
          q = settle ? 1 : ease(since / Math.max(1e-6, dur));
          a = po.wipe ? 1 : (settle ? 1 : ease(since / EASE.fade));
          if (po.wipe) wipeK = q;
        } else if (v.hideT != null && !settle && st.Trun - v.hideT < EASE.fade) { q = 1; a = 1 - ease((st.Trun - v.hideT) / EASE.fade); vis = false; }
        else return null;
        litT = st.litTarget(name);
        alpha = a * (st.dim + (1 - st.dim) * st.lit(name));
      }
      var g = S.push({ cls: 'part', alpha: alpha < 0.9995 ? +alpha.toFixed(3) : null });
      g.setAttribute('data-part', name);
      var restore = S.seedScope(scope + '/part:' + name), saved = [curScope, path, counters];
      curScope = scope + '/part:' + name; path = []; counters = [0]; inPart = name;
      var t0 = S.texts.length, s0 = S.strokes.length, stop = S.track(), out, bb = null;
      try { out = fn(q, S, c); }
      finally { inPart = null; curScope = saved[0]; path = saved[1]; counters = saved[2]; restore(); bb = stop(); S.pop(); }
      if (wipeK < 1 && po.wipe) clip(g, bb, wipeK, po.wipe);
      rec.parts.push({ name: name, top: topOf(name), box: bb, t0: t0, t1: S.texts.length, s0: s0, s1: S.strokes.length, alpha: alpha, lit: litT, vis: vis });
      return out;
    };
    function clip(g, bb, k, dir) {
      if (!bb) return;
      var pad = 28, x = bb.x - pad, y = bb.y - pad, w = bb.w + 2 * pad, h = bb.h + 2 * pad, r;
      if (dir === 'left') r = [x + w * (1 - k), y, w * k, h];          /* reveals from the right edge, moving left */
      else if (dir === 'down') r = [x, y, w, h * k];                    /* from the top, moving down */
      else if (dir === 'up') r = [x, y + h * (1 - k), w, h * k];        /* from the bottom, moving up */
      else r = [x, y, w * k, h];                                        /* 'right': from the left edge, moving right */
      var id = 'fm-wipe' + (++wipes);
      S.defs.insertAdjacentHTML('beforeend', '<clipPath id="' + id + '" clipPathUnits="userSpaceOnUse"><rect x="' + r[0].toFixed(1) + '" y="' + r[1].toFixed(1) +
        '" width="' + Math.max(0, r[2]).toFixed(1) + '" height="' + Math.max(0, r[3]).toFixed(1) + '"/></clipPath>');
      g.setAttribute('clip-path', 'url(#' + id + ')');
    }
    return c;
  }

  /* ------------------------------------------------------------------ one frame */
  function render(L, Th, tl, i, o) {
    var sh = L.shots[i], s = tl.shots[i], n = L.shots.length;
    F.look = Th.look || null;
    var st = stateOf(L, Th, tl, i, o.T, o.upto, !!o.settle, !!o.measure);
    F.look = Th.look || null;              /* again: a camera measure may have drawn in between */
    var meta = { film: L.name, shot: i + 1, n: n, mode: 'film', title: undefined, how: undefined };
    var S = F.stage({ theme: Th, seed: F.filmSeed(L), meta: meta, draft: !!o.draft }), warnings = st.warnings.slice();
    var rec = { parts: [], f0: 0, f1: 0, fs0: 0, fs1: 0, c0: 0, c1: 0, cs0: 0, cs1: 0, box: null };
    if (!o.measure) {
      S.paper();
      /* furniture: theme.filmFurniture if the theme has one (false = none), else the page furniture, guarded */
      var furn = Th.filmFurniture === false ? null : typeof Th.filmFurniture === 'function' ? Th.filmFurniture : (Th.furniture || null);
      rec.f0 = S.texts.length; rec.fs0 = S.strokes.length;
      if (furn && L.furniture !== false && sh.furniture !== false) {
        var nT = S.texts.length, nS = S.strokes.length, fg = S.push({ cls: 'furniture' }), rf = S.seedScope('furniture');
        try { furn(S, meta); }
        catch (e) {
          while (fg.firstChild) fg.removeChild(fg.firstChild);
          S.texts.length = nT; S.strokes.length = nS;
          warnings.push({ rule: 'furnitureError', theme: Th.id, error: String(e && e.message || e) });
        } finally { rf(); S.pop(); }
      }
      rec.f1 = S.texts.length; rec.fs1 = S.strokes.length;
    }
    var cam = st.cam, ident = Math.abs(cam.z - 1) < 1e-4 && Math.abs(cam.x - CX) < 0.05 && Math.abs(cam.y - CY) < 0.05;
    var tf = ident ? null : 'translate(' + CX + ' ' + CY + ') scale(' + cam.z.toFixed(5) + ') translate(' + (-cam.x).toFixed(2) + ' ' + (-cam.y).toFixed(2) + ')';
    var c = makeC(S, L, sh, s, st, o, rec);
    rec.c0 = S.texts.length; rec.cs0 = S.strokes.length;
    var stop = S.track(), rd = S.seedScope(st.run.scope);
    S.push({ cls: 'shot', transform: tf });
    try { sh.draw(S, c); } finally { rd(); rec.box = stop(); S.pop(); }
    rec.c1 = S.texts.length; rec.cs1 = S.strokes.length;
    if (!o.measure) S.finish();
    return { S: S, st: st, c: c, rec: rec, warnings: warnings, s: s, sh: sh };
  }

  /* ------------------------------------------------------------------ lint of one drawn frame */
  function frameLint(r, Th, opts) {
    var S = r.S, st = r.st, rec = r.rec, sh = r.sh, cam = st.cam, z = cam.z;
    var bt = r.s.beats[r.c.beat], floor = Math.max(LIMIT.floor, Th.floor || 0), safe = Th.safe, out = [], warn = r.warnings.slice();
    function X(x) { return CX + (x - cam.x) * z; }
    function Y(y) { return CY + (y - cam.y) * z; }
    function scr(bb) { return F.geo.box(X(bb.x), Y(bb.y), bb.w * z, bb.h * z); }
    function ownerT(k) { for (var j = 0; j < rec.parts.length; j++) { var p = rec.parts[j]; if (k >= p.t0 && k < p.t1) return p; } return null; }
    var texts = [], strokes = [], k;
    for (k = rec.f0; k < rec.f1; k++) { var a = S.texts[k]; texts.push({ a: a, bb: a.bb, size: a.size, lit: true, furn: true }); }
    for (k = rec.c0; k < rec.c1; k++) {
      var b = S.texts[k], ow = ownerT(k);
      texts.push({ a: b, bb: scr(b.bb), size: b.size * z, lit: ow ? !!ow.lit : true, furn: false, part: ow });
    }
    for (k = rec.fs0; k < rec.fs1; k++) strokes.push(S.strokes[k].pts);
    for (k = rec.cs0; k < rec.cs1; k++) { strokes.push(S.strokes[k].pts.map(function (q) { return [X(q[0]), Y(q[1])]; })); }
    var all = opts.only ? null : true;
    function want(rule) { return all || opts.only.indexOf(rule) >= 0; }
    function hit(p, q, pad) { return p.x + pad < q.x + q.w && q.x + pad < p.x + p.w && p.y + pad < q.y + q.h && q.y + pad < p.y + p.h; }
    texts.forEach(function (t, ti) {
      var a = t.a, bb = t.bb, rb = [Math.round(bb.x), Math.round(bb.y), Math.round(bb.w), Math.round(bb.h)];
      if (want('smallText') && t.size < floor - 0.01) out.push({ rule: 'smallText', text: a.str, size: Math.round(t.size), floor: floor });
      if (want('offStage') && t.lit && (bb.x < safe || bb.y < safe || bb.x + bb.w > F.W - safe || bb.y + bb.h > F.H - safe)) out.push({ rule: 'offStage', text: a.str, box: rb });
      var bg = a.on || Th.paper.color, cr = F.color.contrast(a.color, bg), need = a.big ? 3 : 4.5;
      if (want('lowContrast') && a.color.charAt(0) === '#' && cr < need) out.push({ rule: 'lowContrast', text: a.str, ratio: Math.round(cr * 100) / 100, need: need });
      if (want('textOverlap')) for (var j = ti + 1; j < texts.length; j++) if (hit(bb, texts[j].bb, 3)) out.push({ rule: 'textOverlap', text: a.str, other: texts[j].a.str });
      if (a.math || !want('textOnLine')) return;
      var inner = { x: bb.x + 5, y: bb.y + 5, w: bb.w - 10, h: bb.h - 10 }, found = false;
      for (var s2 = 0; s2 < strokes.length && !found; s2++) {
        var P = strokes[s2];
        for (var qn = 0; qn < P.length; qn++) if (P[qn][0] > inner.x && P[qn][0] < inner.x + inner.w && P[qn][1] > inner.y && P[qn][1] < inner.y + inner.h) { found = true; break; }
      }
      if (found) out.push({ rule: 'textOnLine', text: a.str, box: rb });
    });
    var words = [];
    texts.forEach(function (t) { if (t.lit && !t.furn && !t.a.math) words = words.concat(F.screenWords(t.a.str)); });
    var limit = sh.card ? LIMIT.cardWords : LIMIT.words;
    if (want('tooManyWords') && words.length > limit) out.push({ rule: 'tooManyWords', words: words.length, limit: limit, list: words.join(' ') });
    var vis = rec.parts.filter(function (p) { return p.vis; }), explicit = !!st.focus;
    var top = {}, topLit = {};
    vis.forEach(function (p) { top[p.top] = true; if (explicit && p.lit) topLit[p.top] = true; });
    var nTop = Object.keys(top).length, nLit = Object.keys(topLit).length;
    if (want('crowded') && (nTop > LIMIT.topVisible || nLit > LIMIT.topLit))
      out.push({ rule: 'crowded', visible: Object.keys(top), lit: Object.keys(topLit), max: 'visible <= ' + LIMIT.topVisible + ', lit <= ' + LIMIT.topLit + ' (top-level names)' });
    var box = rec.box;
    if (explicit) {
      var lb = null;
      vis.forEach(function (p) { if (p.lit && p.box) lb = union(lb, p.box); });
      if (lb) box = lb;
      else warn.push({ rule: 'focusMissing', focus: st.focus.join(','), note: 'no drawn part is lit' });
    }
    var sbox = box ? scr(box) : null;
    if (!opts.only) {
      if (!sbox) out.push({ rule: 'empty', note: 'shot.draw drew nothing' });
      else {
        var bx = [Math.round(sbox.x), Math.round(sbox.y), Math.round(sbox.w), Math.round(sbox.h)];
        var dx = sbox.cx - CX, dy = sbox.cy - CY;
        if (Math.abs(dx) > LIMIT.dx || Math.abs(dy) > LIMIT.dy) out.push({ rule: 'offCentre', centre: [Math.round(sbox.cx), Math.round(sbox.cy)], max: [LIMIT.dx, LIMIT.dy], box: bx });
        if (sbox.h < LIMIT.hFrac * F.H && sbox.w < LIMIT.wFrac * F.W) out.push({ rule: 'tooSmall', box: bx, need: 'h >= ' + Math.round(LIMIT.hFrac * F.H) + ' or w >= ' + Math.round(LIMIT.wFrac * F.W) });
      }
      if (nTop >= 3 && vis.every(function (p) { return p.lit; })) warn.push({ rule: 'noFocus', visible: Object.keys(top), note: 'every part lit; light one' });
      var sw = bt.words;
      if (!sw || sw > LIMIT.say) warn.push({ rule: 'sayLength', words: sw, want: '1..' + LIMIT.say });
    }
    var allow = (sh.allow || []).concat(bt.b.allow || []), issues = [], allowed = [];
    out.forEach(function (x) { (allow.indexOf(x.rule) >= 0 ? allowed : issues).push(x); });
    return { issues: issues, allowed: allowed, warnings: warn, words: words, top: Object.keys(top), topLit: Object.keys(topLit),
      box: sbox ? [Math.round(sbox.x), Math.round(sbox.y), Math.round(sbox.w), Math.round(sbox.h)] : null };
  }

  /* ------------------------------------------------------------------ public frame call */
  F.filmShot = function (filmId, which, themeId, mount, opts) {
    opts = opts || {};
    var L = film(filmId), Th = F.themes[themeId];
    if (!Th) throw new Error('Fable: no theme "' + themeId + '"');
    var tl = timeline(L, opts.durations), i = F.filmIndex(L, which == null ? 0 : which), s = tl.shots[i];
    var o = { draft: !!opts.draft };
    if (opts.beat != null) {
      var m = clamp(Math.round(+opts.beat), 0, s.beats.length - 1), bt = s.beats[m];
      o.upto = m; o.settle = opts.settle !== false; o.still = true;
      o.T = m === s.beats.length - 1 ? s.dur : bt.start + bt.dur;
    } else if (opts.t != null && opts.t !== '') { o.T = clamp(+opts.t || 0, 0, s.dur); }
    else if (opts.still || opts.p == null || opts.p === '') { o.T = s.dur; o.upto = s.beats.length - 1; o.settle = true; o.still = true; }
    else o.T = clamp(+opts.p || 0, 0, 1) * s.dur;
    var r = render(L, Th, tl, i, o);
    if (mount !== null && mount !== undefined) mount.appendChild(r.S.svg);
    else if (mount === undefined) document.body.appendChild(r.S.svg);
    var res = { S: r.S, dur: s.dur, i: i, n: L.shots.length, p: clamp(o.T / s.dur, 0, 1), t: o.T, beat: r.c.beat, nb: s.beats.length, shot: r.sh,
      run: s.run, scene: s.scene, camZ: +r.st.cam.z.toFixed(3), cam: [+r.st.cam.x.toFixed(1), +r.st.cam.y.toFixed(1), +r.st.cam.z.toFixed(3)],
      focus: r.st.focus, parts: r.rec.parts.map(function (p) { return { name: p.name, alpha: +p.alpha.toFixed(3), lit: p.lit, vis: p.vis }; }) };
    if (opts.lint === false) { res.issues = []; res.allowed = []; res.warnings = r.warnings; res.words = []; return res; }
    var l = frameLint(r, Th, { only: opts.only || null });
    return Object.assign(res, { issues: l.issues, allowed: l.allowed, warnings: l.warnings, words: l.words, box: l.box, top: l.top, topLit: l.topLit });
  };

  /* lint of beat m: every rule at its settled end, plus offStage and textOverlap mid-beat (mid-motion) */
  F.filmBeatLint = function (filmId, which, m, themeId, opts) {
    opts = opts || {};
    var L = film(filmId), tl = timeline(L, opts.durations), i = F.filmIndex(L, which), s = tl.shots[i], bt = s.beats[m];
    var a = F.filmShot(filmId, i, themeId, null, { beat: m, durations: opts.durations });
    var mid = s.beats.length === 1 ? 0.5 * s.dur : bt.start + bt.dur / 2;
    var b = F.filmShot(filmId, i, themeId, null, { t: mid, durations: opts.durations, only: ['offStage', 'textOverlap'] });
    var seen = {};
    function sig(x) { return x.rule + '|' + (x.text || '') + '|' + (x.other || ''); }
    a.issues.concat(a.allowed).forEach(function (x) { seen[sig(x)] = true; });
    var issues = a.issues.slice(), allowed = a.allowed.slice(), allow = (a.shot.allow || []).concat(bt.b.allow || []);
    b.issues.concat(b.allowed).forEach(function (x) {
      if (seen[sig(x)]) return;
      seen[sig(x)] = true;
      (allow.indexOf(x.rule) >= 0 ? allowed : issues).push(Object.assign({ mid: true }, x));
    });
    return { i: i, id: a.shot.id, n: a.n, m: m, nb: s.beats.length, key: bt.key, say: bt.say, dur: s.dur, beatDur: bt.dur, run: s.run, scene: s.scene,
      issues: issues, allowed: allowed, warnings: a.warnings, words: a.words, box: a.box, top: a.top, topLit: a.topLit, camZ: a.camZ, focus: a.focus };
  };
  /* every beat of a shot, merged (issues carry their beat number b, 1-based) */
  F.filmLint = function (filmId, which, themeId, opts) {
    var L = film(filmId), tl = timeline(L, (opts || {}).durations), i = F.filmIndex(L, which), s = tl.shots[i];
    var out = { i: i, id: L.shots[i].id, n: L.shots.length, dur: s.dur, issues: [], allowed: [], warnings: [], words: [], box: null, beats: [] };
    s.beats.forEach(function (bt) {
      var l = F.filmBeatLint(filmId, i, bt.m, themeId, opts), tag = function (x) { return Object.assign({ b: bt.m + 1 }, x); };
      out.issues = out.issues.concat(l.issues.map(tag)); out.allowed = out.allowed.concat(l.allowed.map(tag));
      out.warnings = out.warnings.concat(l.warnings.map(tag)); out.words = l.words; out.box = l.box; out.beats.push(l);
    });
    return out;
  };
})();
