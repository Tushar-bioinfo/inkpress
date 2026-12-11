/* Fable films — film > scene > shot > beat > part. Plugin copy of atelier/fable/kernel/film.js, plus the cutText, edgeSliver and stackedParts lint (see AUTHOR.md).
 *
 *   Fable.film({ id, name, theme?, voice?, speed?, mode?, seed?, furniture?, series?, part?, use?, shots: [shot] })
 *     mode = 'quick' marks a short film asked for as such: it only moves the filmSize window (tools/plan.mjs RANGE.quick)
 *     series = '<slug>' of <project>/series/<slug>.json, part = episode number, use = ['series/x-shared.js', ...]
 *     (project paths of helper scripts that tools/film.mjs loads before the film; series/<slug>-shared.js is added when it exists)
 *   shot = { id, scene?, draw(S, c), min?, card?, allow?, furniture?,
 *            beats: [{ say, show, hide, focus, cam, set, pause, allow }] }
 *   set = { name: value, over?, as? } | { name: { to, over?, as?, after? } }
 *         as = how the number moves in time (F.filmLaws): ease (default), linear, in, out, spring, step; after = delay in seconds
 *        | { ..., say, show?, hide?, focus?, cam?, set?, pause? }          (shorthand: one beat)
 *
 *   Fable.filmShot(filmId, index | shotId, themeId, mount, { p | t | beat, settle, still, draft, lint, durations })
 *     -> { S, issues, allowed, warnings, words, dur, i, n, p, t, beat, nb, shot, box, top, topLit, camZ, run }
 *   Fable.filmBeatLint(filmId, which, m, themeId, { durations })   lint of beat m (0-based) at its settled end
 *   Fable.filmLint(filmId, which, themeId, { durations })          every beat of a shot, merged
 *   Fable.filmInfo(filmId, durations) -> { ..., total, shots: [{ i, id, scene, run, start, dur, beats: [...] }] }
 *   c.part(name, fn, { wipe, dur, tie })   tie = a part name: this part is lit whenever focus lights that name (a callout
 *     that follows its subject); a tied part never counts toward the lit limit
 *   c.carry(fromBox, toBox, q?) -> { dx, dy, k, x, y, w, h, cx, cy, transform }   ease-out glide of a thing drawn at toBox,
 *     starting where it sat in the shot before (fromBox); q defaults to the first 1.2 s of the shot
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
  var TIMING = { wps: 2.4, est: 0.5, gap: 0.55, hold: 0.9, cutHold: 1.2, leadScene: 0.35, leadBeat: 0.12, leadCard: 0.2, min: 2.5, edgePad: 0.06, maxGap: 3.0, thinkMin: 3.5, thinkMax: 4.5, silentMin: 0.25 };
  var LEGACY_TIMING = { gap: 0.82, maxGap: 2.77, thinkMin: 2.27, thinkPad: 0.27 };
  var PAUSE_NAMES = { short: 0.7, land: 1.3, breath: 1.7 };
  var ADAPTIVE_PAUSES = { bridge: 1.50, short: 1.50, known: 1.65, see: 1.85, anim: 2.00, term: 2.15, land: 2.45, cut: 2.55, breath: 2.65, think: 3.50 };
  var PUBLIC_PAUSES = Object.keys(ADAPTIVE_PAUSES).filter(function (k) { return k !== 'short'; });
  var EASE = { fade: 0.4, dur: 0.6, focus: 0.6, cam: 1.2, set: 1.4 };
  F.filmTiming = TIMING;
  F.filmLegacyTiming = LEGACY_TIMING;
  F.filmAdaptivePauses = ADAPTIVE_PAUSES;
  F.filmEaseTimes = EASE;
  F.filmFps = 30;
  var LIMIT = { words: 6, cardWords: 5, floor: 40, dx: 170, dy: 120, hFrac: 0.45, wFrac: 0.45, say: 24,
    topVisible: 5, topLit: 2, lean: 1.3, zMin: 1, zMax: 3, dim: 0.3, walk: 0.48, cells: 30, cellWords: 3, solid: 0.5 };
  F.filmLimits = LIMIT;
  var FILM_KEYS = ['id', 'name', 'theme', 'voice', 'speed', 'pace', 'mode', 'seed', 'furniture', 'allow', 'series', 'part', 'use', 'pronounce', 'cue', 'shots'];
  var SHOT_KEYS = ['id', 'scene', 'draw', 'min', 'think', 'card', 'allow', 'furniture', 'cue', 'beats'];
  var SHORT_SHOT_KEYS = ['id', 'scene', 'draw', 'min', 'think', 'card', 'allow', 'furniture', 'cue', 'say', 'show', 'hide', 'focus', 'cam', 'set', 'pause'];
  var BEAT_KEYS = ['say', 'show', 'hide', 'focus', 'cam', 'set', 'pause', 'allow', 'cue'];
  var SHORT_KEYS = ['say', 'show', 'hide', 'focus', 'cam', 'set', 'pause'];
  var CAM_KEYS = ['on', 'fit', 'z'];
  var CX = 960, CY = 540;
  /* the attention system (Fitted Plate + strict 1-underline + table/region wash): the kernel says where and when
     (footprints, travel, timing, fitted plates); the look draws underlines and washes (Th.film.cue(S, state)).
       - Solid shapes (>= 0.67 ink opacity, non-KO) & thick solid strokes/arrows (>= 8 px) -> Fitted Plate in the other ink.
       - Text-only parts >= 66 px (excluding hero L.num/L.card) -> Fitted Glyph Plate (0.06em x 0.05em).
       - One short L.eqRow sub-component (< 66 px, with variable letter, w <= 6*size, no L.term lit) -> strict 1 pink underline.
       - Table spots (tb:col/row/cell/head) & explicit c.spot boxes (<= 25% area) -> fill wash & glide.
     lead = seconds before the voice; revealLag = seconds after reveal starts before marks begin (never on blank paper);
     area = max box wash, lineArea = max underline/stroke wash (share of frame); mathAir = least gap (x size) under KaTeX. */
  var CUE = { travel: 0.42, lead: 0.20, revealLag: 0.15, far: 900, flip: 3, area: 0.25, lineArea: 0.45, maxParts: 2, maxLines: 3, maxStrokes: 6, pad: 0.12, strokePad: 28, boxPad: 14, mathInset: 0.13, mathAir: 0.03 };
  F.filmCue = CUE;
  var PLATE = { off: [6, 5], opacity: 0.92, enterDur: 0.30, minGlyph: 66, pale: 0.67, thin: 8, strokeCap: 7.8, fitT: 60, fitMin: 0.6, em: [0.06, 0.05], maskPad: 32 };
  F.filmPlate = PLATE;
  function cueFlag(v, where) {
    if (v === undefined || typeof v === 'boolean') return v;
    throw new Error(where + ": cue must be true or false here (a beat takes cue: 'name' or cue: false)");
  }

  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k) && o[k] !== undefined; }
  F.filmEase = function (t) { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var ease = F.filmEase;
  function easeOutCubic(t) { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); }
  F.plateEnter = easeOutCubic;
  /* time laws for `set`: how a number moves from its old value (0) to its new one (1) while t runs 0..1.
     in / out = constant speeding up / braking; spring passes the target once (about 16 %) and settles; step jumps at the start. */
  var LAWS = {
    ease: ease,
    linear: function (t) { return clamp(t, 0, 1); },
    in: function (t) { t = clamp(t, 0, 1); return t * t; },
    out: function (t) { t = clamp(t, 0, 1); return 1 - (1 - t) * (1 - t); },
    spring: function (t) { t = clamp(t, 0, 1); return t >= 1 ? 1 : 1 - Math.exp(-5 * t) * Math.cos(2.5 * Math.PI * t); },
    step: function (t) { return t >= 0 ? 1 : 0; }
  };
  var LAW_NAMES = Object.keys(LAWS), SET_KEYS = ['to', 'over', 'as', 'after'];
  F.filmLaws = LAWS;
  function capFirst(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }   /* spoken-number helpers return lowercase */
  F.sayWords = function (say) { var s = String(say || '').trim(); return s ? s.split(/[\s-]+/).filter(Boolean).length : 0; };
  F.screenWords = function (str) {
    return String(str || '').split(/\s+/).filter(function (w) { var m = w.match(/\p{L}/gu); return m && m.length >= 2; });
  };
  /* part name n is named by key k when n === k or n starts with k + ':' */
  function matches(n, k) { return n === k || n.lastIndexOf(k + ':', 0) === 0; }
  function matchesAny(n, keys) { for (var i = 0; i < keys.length; i++) if (matches(n, keys[i])) return true; return false; }
  F.filmMatches = matches;
  function topOf(n) { var k = n.indexOf(':'); return k < 0 ? n : n.slice(0, k); }

  /* ------------------------------------------------------------------ normalise a film */
  function editDist(a, b) {
    var m = a.length, n = b.length, dp = [], i, j;
    for (i = 0; i <= m; i++) dp[i] = [i];
    for (j = 0; j <= n; j++) dp[0][j] = j;
    for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
    return dp[m][n];
  }
  function nearest(k, keys) {
    var best = null, bestD = 1e9, kl = k.toLowerCase();
    for (var i = 0; i < keys.length; i++) {
      var d = editDist(kl, keys[i].toLowerCase());
      if (d < bestD) { bestD = d; best = keys[i]; }
    }
    return best && bestD <= Math.max(3, Math.ceil(k.length / 2)) ? best : null;
  }
  function checkKeys(obj, valid, where, kind) {
    Object.keys(obj).forEach(function (k) {
      if (valid.indexOf(k) < 0) {
        var near = nearest(k, valid);
        throw new Error(where + ': unknown ' + kind + ' field "' + k + '"' + (near ? ' (did you mean "' + near + '"?)' : '') + '; fields: ' + valid.join(', '));
      }
    });
  }
  function allowList(v, where) {
    if (v == null) return [];
    var a = Array.isArray(v) ? v : [v];
    a.forEach(function (k) { if (typeof k !== 'string' || !k) throw new Error(where + ': allow takes a rule name or a list of rule names'); });
    return a.slice();
  }
  function keyList(v, where, field) {
    if (v == null) return null;
    var a = Array.isArray(v) ? v : [v];
    a.forEach(function (k) { if (typeof k !== 'string' || !k) throw new Error(where + ': ' + field + ' takes a part name or a list of names'); });
    return a.slice();
  }
  function normCam(v, where) {
    if (v === 'wide') return { wide: true };
    if (!v || typeof v !== 'object') throw new Error(where + ": cam must be 'wide' or { on, fit | z }");
    checkKeys(v, CAM_KEYS, where, 'cam');
    if (v.on == null) throw new Error(where + ": cam must be 'wide' or { on, fit | z }");
    var on = v.on, o = { fit: v.fit != null ? +v.fit : null, z: v.z != null ? +v.z : null };
    if (Array.isArray(on) && on.length === 2 && typeof on[0] === 'number' && typeof on[1] === 'number') o.point = [on[0], on[1]];
    else o.keys = keyList(on, where, 'cam.on');
    return o;
  }
  function lawName(v, where, k) {
    if (v == null) return 'ease';
    if (typeof v !== 'string' || !LAWS.hasOwnProperty(v)) {
      var near = typeof v === 'string' ? nearest(v, LAW_NAMES) : null;
      throw new Error(where + ': set.' + k + ' has unknown as "' + v + '"' + (near ? ' (did you mean "' + near + '"?)' : '') + '; as is one of: ' + LAW_NAMES.join(', '));
    }
    return v;
  }
  /* `over` (seconds) and `as` (a law name) beside the names are shared defaults; a number named `as` stays a number */
  function normSet(v, where) {
    if (!v || typeof v !== 'object') throw new Error(where + ': set must be an object { name: value }');
    var over = v.over != null ? +v.over : EASE.set, sharedAs = typeof v.as === 'string', as = sharedAs ? lawName(v.as, where, 'as') : 'ease', out = [];
    Object.keys(v).forEach(function (k) {
      if (k === 'over' || (k === 'as' && sharedAs)) return;
      var x = v[k], e;
      if (x && typeof x === 'object') {
        checkKeys(x, SET_KEYS, where + ' set.' + k, 'set');
        e = { key: k, to: +x.to, over: x.over != null ? +x.over : over, as: x.as != null ? lawName(x.as, where, k) : as, after: x.after != null ? +x.after : 0 };
      } else e = { key: k, to: +x, over: over, as: as, after: 0 };
      if (!isFinite(e.to)) throw new Error(where + ': set.' + k + ' is not a number');
      if (!(e.after >= 0) || !isFinite(e.after)) throw new Error(where + ': set.' + k + ' after must be seconds >= 0');
      out.push(e);
    });
    return out;
  }
  function normPause(v, where) {
    if (v == null || v === '') return { kind: 'auto', name: null, val: 0 };
    if (typeof v === 'boolean') throw new Error(where + ': pause must be seconds >= 0 or ' + PUBLIC_PAUSES.join('|') + ', not ' + v);
    if (typeof v === 'string') {
      if (has(ADAPTIVE_PAUSES, v)) return { kind: 'name', name: v, val: ADAPTIVE_PAUSES[v] };
      throw new Error(where + ': unknown pause "' + v + '"; use seconds or one of: ' + PUBLIC_PAUSES.join(', '));
    }
    var n = +v;
    if (!isFinite(n) || n < 0) throw new Error(where + ': pause must be seconds >= 0 or ' + PUBLIC_PAUSES.join('|'));
    return { kind: 'num', name: null, val: n };
  }
  function normBeat(b, where) {
    checkKeys(b, BEAT_KEYS, where, 'beat');
    var p = normPause(b.pause, where);
    if (b.cue !== undefined && b.cue !== false && !(typeof b.cue === 'string' && b.cue))
      throw new Error(where + ": cue must be false or one name ('eq:2', 'tb:col:0', a part or a c.spot name)");
    return {
      cue: b.cue,
      say: capFirst(String(b.say == null ? '' : b.say).trim()),
      show: keyList(b.show, where, 'show') || [], hide: keyList(b.hide, where, 'hide') || [],
      hasFocus: has(b, 'focus') || b.focus === null, focus: keyList(b.focus, where, 'focus'),
      cam: b.cam == null ? null : normCam(b.cam, where),
      set: b.set == null ? [] : normSet(b.set, where),
      pause: p.val, pauseKind: p.kind, pauseName: p.name, allow: allowList(b.allow, where)
    };
  }
  function isTermPart(k) {
    var s = String(k || '').toLowerCase();
    return s === 'term' || s.indexOf('term:') === 0 || s.slice(-5) === ':term' || s.indexOf(':term:') >= 0;
  }

  F.film = function (def) {
    if (!def || !def.id) throw new Error('Fable.film: needs an id');
    if (F.films[def.id]) throw new Error('Fable.film: duplicate film id "' + def.id + '"');
    checkKeys(def, FILM_KEYS, 'Fable.film "' + def.id + '"', 'film');
    if (!def.shots || !def.shots.length) throw new Error('Fable.film "' + def.id + '": needs shots');
    def.allow = allowList(def.allow, 'Fable.film "' + def.id + '"');
    def.cue = cueFlag(def.cue, 'Fable.film "' + def.id + '"');
    var fw = 'Fable.film "' + def.id + '"';
    if (def.series != null && (typeof def.series !== 'string' || !/^[\w-]+$/.test(def.series))) throw new Error(fw + ': series must be a slug (letters, digits, - or _), as in series/<slug>.json');
    if (def.part != null && !(Number.isInteger(+def.part) && +def.part >= 1)) throw new Error(fw + ': part must be an episode number 1, 2, 3 ...');
    if (def.use != null) {
      def.use = Array.isArray(def.use) ? def.use.slice() : [def.use];
      def.use.forEach(function (u) { if (typeof u !== 'string' || !u) throw new Error(fw + ': use takes a project path or a list of them (series/x-shared.js)'); });
    }
    if (def.pace != null && def.pace !== 'adaptive' && def.pace !== 'legacy') {
      throw new Error(fw + ': pace must be "adaptive" or "legacy"');
    }
    if (def.mode != null && def.mode !== 'quick') {
      throw new Error(fw + ': mode must be "quick"; omit it for a full film (adv is not a film key)');
    }
    if (def.pronounce != null) {
      if (typeof def.pronounce !== 'object' || Array.isArray(def.pronounce)) throw new Error(fw + ': pronounce must be an object { term: "spoken words" }');
      Object.keys(def.pronounce).forEach(function (k) {
        if (typeof def.pronounce[k] !== 'string') throw new Error(fw + ': pronounce["' + k + '"] must be a string');
      });
    }
    var seen = {};
    def.shots.forEach(function (sh, i) {
      if (!sh || typeof sh.draw !== 'function') throw new Error('Fable.film "' + def.id + '": shot ' + (i + 1) + ' needs draw(S, c)');
      if (sh.id == null) sh.id = 's' + (i + 1);
      sh.id = String(sh.id);
      if (!/^[\w-]+$/.test(sh.id)) throw new Error('Fable.film "' + def.id + '": shot id "' + sh.id + '" must be letters, digits, - or _');
      if (seen[sh.id]) throw new Error('Fable.film "' + def.id + '": two shots have id "' + sh.id + '"');
      seen[sh.id] = true;
      var where = 'Fable.film "' + def.id + '" shot "' + sh.id + '"';
      sh.allow = allowList(sh.allow, where);
      var shortCue = sh.beats == null && typeof sh.cue === 'string' ? sh.cue : undefined;   /* a one-beat shot: a name is its beat's */
      sh.cue = cueFlag(shortCue !== undefined ? undefined : sh.cue, where);
      if (sh.think != null && (!(typeof sh.think === 'number' && isFinite(sh.think) && sh.think >= 0))) throw new Error(where + ': think must be seconds >= 0');
      if (sh.beats != null) {
        if (!Array.isArray(sh.beats) || !sh.beats.length) throw new Error(where + ': beats must be a non-empty list');
        SHORT_KEYS.forEach(function (k) {
          if (has(sh, k) || (k === 'focus' && sh.focus === null)) throw new Error(where + ': has both beats and shot-level "' + k + '"; put it in a beat');
        });
        checkKeys(sh, SHOT_KEYS, where, 'shot');
        sh._beats = sh.beats.map(function (b, m) { return normBeat(b || {}, where + ' beat ' + (m + 1)); });
      } else {
        checkKeys(sh, SHORT_SHOT_KEYS, where, 'shot');
        var one = {};
        SHORT_KEYS.forEach(function (k) { if (has(sh, k) || (k === 'focus' && sh.focus === null)) one[k] = sh[k]; });
        if (shortCue !== undefined) one.cue = shortCue;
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

  function legacyPauseOf(b) {
    if (b.pauseKind === 'name') return has(PAUSE_NAMES, b.pauseName) ? PAUSE_NAMES[b.pauseName] : b.pause;
    return b.pause;
  }
  function inferAutoTier(b, sh, sceneVis, isLastInShot, isCutNext) {
    var hasShow = b.show.length > 0, hasHide = b.hide.length > 0, hasCam = !!b.cam, hasSet = b.set.length > 0;
    var hasFocusKeys = b.hasFocus && Array.isArray(b.focus) && b.focus.length > 0;
    var hasFocusReset = b.hasFocus && b.focus === null;
    var visKeys = Object.keys(sceneVis);
    var focusHasNew = hasFocusKeys && b.focus.some(function (k) {
      return !visKeys.some(function (v) { return matches(k, v); });
    });
    var hasTerm = b.show.some(isTermPart) || (hasFocusKeys && b.focus.some(isTermPart));
    var tier, target;
    if (hasTerm) { tier = 'term'; target = ADAPTIVE_PAUSES.term; }
    else if (hasCam || hasSet) { tier = 'anim'; target = ADAPTIVE_PAUSES.anim; }
    else if (hasShow || hasHide || sh.card || focusHasNew) { tier = 'see'; target = ADAPTIVE_PAUSES.see; }
    else if (hasFocusKeys || hasFocusReset) { tier = 'known'; target = ADAPTIVE_PAUSES.known; }
    else { tier = 'bridge'; target = ADAPTIVE_PAUSES.bridge; }
    if (isLastInShot && isCutNext && !sh.card) {
      tier = tier === 'term' ? 'cut+term' : 'cut';
      target = Math.max(target, ADAPTIVE_PAUSES.cut);
    }
    return { tier: tier, target: clamp(target, ADAPTIVE_PAUSES.bridge, TIMING.maxGap) };
  }
  function inferAdaptiveTarget(b, sh, sceneVis, isLastInShot, isCutNext, nextLead) {
    var auto = inferAutoTier(b, sh, sceneVis, isLastInShot, isCutNext);
    if (isLastInShot && sh.think > 0) {
      var rawThink = +sh.think;
      var clampedThink = clamp(rawThink, TIMING.thinkMin, TIMING.thinkMax);
      var thinkNote = Math.abs(clampedThink - rawThink) > 1e-6 ? 'from ' + rawThink : null;
      return { tier: 'think', target: clampedThink, source: 'shot:think', cap: TIMING.thinkMax, note: thinkNote, ignoredPause: null };
    }
    if (b.pauseKind === 'name') {
      var nm = b.pauseName, tgt = ADAPTIVE_PAUSES[nm];
      var cap = nm === 'think' ? TIMING.thinkMax : TIMING.maxGap;
      if (isLastInShot && isCutNext && !sh.card && nm !== 'think') {
        if (nm === 'land' || nm === 'breath') tgt = Math.max(tgt, ADAPTIVE_PAUSES.breath);
        else tgt = Math.max(tgt, ADAPTIVE_PAUSES.cut);
      }
      var expTgt = clamp(tgt, 0.4, cap);
      if (expTgt < auto.target - 1e-6) {
        return { tier: auto.tier, target: auto.target, source: 'auto:' + auto.tier, cap: TIMING.maxGap, note: null, ignoredPause: "'" + nm + "'" };
      }
      return { tier: nm, target: expTgt, source: 'explicit:' + nm, cap: cap, note: null, ignoredPause: null };
    }
    if (b.pauseKind === 'num') {
      var raw = TIMING.edgePad + TIMING.gap + b.pause + nextLead;
      var expNum = clamp(raw, 0.4, TIMING.maxGap);
      if (expNum < auto.target - 1e-6) {
        return { tier: auto.tier, target: auto.target, source: 'auto:' + auto.tier, cap: TIMING.maxGap, note: null, ignoredPause: String(b.pause) };
      }
      return { tier: 'num', target: expNum, source: 'explicit:num', cap: TIMING.maxGap, note: null, ignoredPause: null };
    }
    return { tier: auto.tier, target: auto.target, source: 'auto:' + auto.tier, cap: TIMING.maxGap, note: null, ignoredPause: null };
  }
  function updateSceneVis(sceneVis, b) {
    b.hide.forEach(function (k) {
      Object.keys(sceneVis).forEach(function (v) { if (matches(v, k)) delete sceneVis[v]; });
    });
    b.show.forEach(function (k) { sceneVis[k] = true; });
    if (b.hasFocus && Array.isArray(b.focus)) b.focus.forEach(function (k) { sceneVis[k] = true; });
  }
  function maxSetEndOf(b) {
    var mx = 0;
    b.set.forEach(function (x) { mx = Math.max(mx, (x.after || 0) + (x.as === 'step' ? 0.1 : x.over)); });
    return mx;
  }

  /* ------------------------------------------------------------------ timeline (cached per durations object) */
  var TLC = { L: null, durs: null, tl: null };
  function timeline(L, durs) {
    durs = durs || {};
    if (TLC.L === L && TLC.durs === durs) return TLC.tl;
    var legacyPace = L.pace === 'legacy';
    var runs = [], rawShots = [], sceneVis = {};
    /* Pass 1: build shots and beat durations */
    L.shots.forEach(function (sh, i) {
      var name = sh.scene || null, last = runs[runs.length - 1];
      var isNewScene = !(name && last && last.name === name);
      if (isNewScene) {
        last = { k: runs.length, name: name, scope: 'scene:' + (name || sh.id), shots: [], ev: [], legacy: true, len: 0 };
        runs.push(last);
        sceneVis = {};
      }
      var nextSh = L.shots[i + 1], isCutNext = !!nextSh && !(name && nextSh.scene === name);
      var t = 0, endHold = 0, silSinceVoice = null;
      var beats = sh._beats.map(function (b, m) {
        var key = F.filmBeatKey(sh.id, m), a = durs[key];
        a = a != null && isFinite(a) && +a > 0 ? +a : null;
        var words = F.sayWords(b.say);
        var speechDur = a != null ? a : words / TIMING.wps;
        var lead = !b.say ? 0 : (sh.card ? TIMING.leadCard : (isNewScene && m === 0 ? TIMING.leadScene : TIMING.leadBeat));
        var isLastInShot = m === sh._beats.length - 1;
        var nextInShot = sh._beats[m + 1];
        if (legacyPace) {
          var lp = legacyPauseOf(b);
          var postLeg = (a != null ? LEGACY_TIMING.gap : TIMING.est) + lp;
          if (b.say && nextInShot && nextInShot.say) postLeg = Math.min(postLeg, Math.max(0, LEGACY_TIMING.maxGap - (sh.card ? TIMING.leadCard : TIMING.leadBeat)));
          var dLeg = lead + speechDur + postLeg;
          var oLeg = { m: m, key: key, say: b.say, words: words, audio: a, lead: lead, start: t, dur: dLeg, b: b,
            pauseTier: 'legacy', pauseSource: 'legacy', pauseNote: null, ignoredPause: null, byMin: false, targetHeard: null, heardGap: null };
          t += dLeg;
          updateSceneVis(sceneVis, b);
          return oLeg;
        }
        if (!b.say) {
          var autoSil = inferAutoTier(b, sh, sceneVis, isLastInShot, isCutNext);
          var clampedThinkSil = (isLastInShot && sh.think > 0) ? clamp(+sh.think, TIMING.thinkMin, TIMING.thinkMax) : 0;
          var silAutoTarget = clampedThinkSil > 0 ? Math.max(autoSil.target, clampedThinkSil) : autoSil.target;
          var silentDur = b.pauseKind === 'num' ? b.pause : b.pauseKind === 'name' ? b.pause : TIMING.est;
          silentDur = Math.max(TIMING.silentMin, silentDur, maxSetEndOf(b));
          if (silSinceVoice != null) silSinceVoice += silentDur;
          var silTier = clampedThinkSil > 0 ? 'think' : 'silent';
          var silSource = clampedThinkSil > 0 ? 'shot:think' : 'silent';
          var silNote = (clampedThinkSil > 0 && Math.abs(clampedThinkSil - +sh.think) > 1e-6) ? 'from ' + sh.think : null;
          if (isLastInShot) {
            var baseHoldSil = isCutNext ? TIMING.cutHold : TIMING.hold;
            var hasNextVoicedSil = !!(nextSh && nextSh._beats[0] && nextSh._beats[0].say);
            var nextLeadSil = hasNextVoicedSil ? (nextSh.card ? TIMING.leadCard : (isCutNext ? TIMING.leadScene : TIMING.leadBeat)) : 0;
            if (clampedThinkSil > 0) {
              var priorSil = silSinceVoice != null ? silSinceVoice : silentDur;
              endHold = Math.max(baseHoldSil, clampedThinkSil - priorSil - nextLeadSil);
            } else {
              endHold = baseHoldSil;
            }
          }
          var oSil = { m: m, key: key, say: b.say, words: 0, audio: null, lead: 0, start: t, dur: silentDur, b: b,
            pauseTier: silTier, pauseSource: silSource, pauseNote: silNote, ignoredPause: null, byMin: false,
            targetHeard: null, heardGap: null, _postVoice: 0, _target: silAutoTarget, _autoTarget: silAutoTarget, _cap: clampedThinkSil > 0 ? TIMING.thinkMax : TIMING.maxGap };
          t += silentDur;
          updateSceneVis(sceneVis, b);
          return oSil;
        }
        var nextLead = 0, hasNextVoiced = false;
        if (!isLastInShot) {
          if (nextInShot && nextInShot.say) { nextLead = sh.card ? TIMING.leadCard : TIMING.leadBeat; hasNextVoiced = true; }
        } else if (nextSh && nextSh._beats[0] && nextSh._beats[0].say) {
          nextLead = nextSh.card ? TIMING.leadCard : (isCutNext ? TIMING.leadScene : TIMING.leadBeat);
          hasNextVoiced = true;
        }
        var inf = inferAdaptiveTarget(b, sh, sceneVis, isLastInShot, isCutNext, nextLead);
        var wantTimelineGap = Math.max(0.25, inf.target - TIMING.edgePad);
        var setEnd = maxSetEndOf(b), postVoice, heardGap = null;
        var targetHeard = hasNextVoiced ? inf.target : null;
        if (!isLastInShot) {
          postVoice = hasNextVoiced ? Math.max(0.25, wantTimelineGap - nextLead) : Math.max(0.25, TIMING.gap);
          if (setEnd > lead + speechDur + postVoice) {
            postVoice = Math.min(Math.max(postVoice, inf.cap - TIMING.edgePad - nextLead), setEnd - (lead + speechDur));
          }
          heardGap = hasNextVoiced ? +(TIMING.edgePad + postVoice + nextLead).toFixed(3) : null;
        } else if (!nextSh) {
          postVoice = TIMING.gap;
          if (setEnd > lead + speechDur + postVoice) {
            postVoice = Math.min(Math.max(postVoice, inf.cap - TIMING.edgePad), setEnd - (lead + speechDur));
          }
          var hasExplicitOrThink = b.pauseKind !== 'auto' || sh.think > 0;
          endHold = hasExplicitOrThink ? Math.max(TIMING.hold, inf.target - TIMING.edgePad - postVoice) : TIMING.hold;
          heardGap = null;
        } else if (!hasNextVoiced) {
          postVoice = TIMING.gap;
          if (setEnd > lead + speechDur + postVoice) {
            postVoice = Math.min(Math.max(postVoice, inf.cap - TIMING.edgePad), setEnd - (lead + speechDur));
          }
          endHold = 0;
          heardGap = null;
        } else if (sh.think > 0 || isCutNext) {
          postVoice = Math.min(TIMING.gap, Math.max(0.25, wantTimelineGap - nextLead));
          if (setEnd > lead + speechDur + postVoice) {
            postVoice = Math.min(Math.max(postVoice, inf.cap - TIMING.edgePad - nextLead), setEnd - (lead + speechDur));
          }
          endHold = Math.max(0, wantTimelineGap - postVoice - nextLead);
          heardGap = +(TIMING.edgePad + postVoice + endHold + nextLead).toFixed(3);
        } else {
          postVoice = Math.max(0.25, wantTimelineGap - nextLead);
          if (setEnd > lead + speechDur + postVoice) {
            postVoice = Math.min(Math.max(postVoice, inf.cap - TIMING.edgePad - nextLead), setEnd - (lead + speechDur));
          }
          endHold = 0;
          heardGap = +(TIMING.edgePad + postVoice + endHold + nextLead).toFixed(3);
        }
        var d = lead + speechDur + postVoice;
        silSinceVoice = TIMING.edgePad + postVoice;
        var o = { m: m, key: key, say: b.say, words: words, audio: a, lead: lead, start: t, dur: d, b: b,
          pauseTier: inf.tier, pauseSource: inf.source, pauseNote: inf.note, ignoredPause: inf.ignoredPause, byMin: false,
          targetHeard: targetHeard, heardGap: heardGap, _postVoice: postVoice, _target: inf.target, _autoTarget: inf.target, _cap: inf.cap };
        t += d;
        updateSceneVis(sceneVis, b);
        return o;
      });
      if (legacyPace) {
        var baseHold = sh.think > 0 ? Math.max(LEGACY_TIMING.thinkMin, +sh.think + LEGACY_TIMING.thinkPad) : (isCutNext ? TIMING.cutHold : TIMING.hold);
        endHold = baseHold;
        var lb = beats[beats.length - 1];
        if (nextSh && lb && lb.say) {
          var nextFirst = nextSh._beats[0];
          var nextLeadL = nextFirst && nextFirst.say ? (nextSh.card ? TIMING.leadCard : (isCutNext ? TIMING.leadScene : TIMING.leadBeat)) : 0;
          var lbPost = lb.dur - lb.lead - (lb.audio != null ? lb.audio : lb.words / TIMING.wps);
          var over = lbPost + nextLeadL - LEGACY_TIMING.maxGap;
          if (nextFirst && nextFirst.say && over > 1e-9) { lb.dur -= over; t -= over; lbPost -= over; }
          var wantTotal = sh.think > 0
            ? Math.min(LEGACY_TIMING.maxGap, Math.max(LEGACY_TIMING.thinkMin, +sh.think + LEGACY_TIMING.thinkPad))
            : Math.min(LEGACY_TIMING.maxGap, lbPost + baseHold + nextLeadL);
          endHold = Math.max(0, wantTotal - lbPost - nextLeadL);
        } else {
          endHold = Math.min(baseHold, LEGACY_TIMING.maxGap);
        }
      }
      var dur = Math.max(sh.min || TIMING.min, t + endHold);
      rawShots.push({ i: i, sh: sh, id: sh.id, scene: name, runObj: last, t: t, endHold: endHold, dur: dur, hold: dur - t, beats: beats });
    });

    /* Pass 2 (adaptive): inter-voiced silence floor across silent beats (rule 8) + shot min stretching (rule 2) */
    if (!legacyPace) {
      var flat = [];
      rawShots.forEach(function (rs) {
        rs.beats.forEach(function (bt) { flat.push({ rs: rs, bt: bt }); });
      });
      for (var fi = 0; fi < flat.length; fi++) {
        var V = flat[fi];
        if (!V.bt.say) continue;
        var ni = -1;
        for (var fj = fi + 1; fj < flat.length; fj++) { if (flat[fj].bt.say) { ni = fj; break; } }
        if (ni < 0) {
          if (V.rs.sh.think > 0 && V.bt.m === V.rs.beats.length - 1 && V.rs.i < rawShots.length - 1) {
            var trailSpan = V.bt._postVoice + V.rs.hold;
            for (var ti = V.rs.i + 1; ti < rawShots.length; ti++) trailSpan += rawShots[ti].dur;
            var trailMiss = V.bt._target - (TIMING.edgePad + trailSpan);
            if (trailMiss > 1e-6) {
              V.rs.endHold = V.rs.hold + trailMiss;
              V.rs.dur = Math.max(V.rs.sh.min || TIMING.min, V.rs.t + V.rs.endHold);
              V.rs.hold = V.rs.dur - V.rs.t;
            }
          }
          V.bt.heardGap = null; V.bt.targetHeard = null; continue;
        }
        var W = flat[ni];
        if (ni === fi + 1) {
          if (V.rs !== W.rs) {
            var extraMin = V.rs.dur - (V.rs.t + V.rs.endHold);
            if (extraMin > 1e-6 && V.bt.heardGap != null) {
              V.bt.heardGap = +(V.bt.heardGap + extraMin).toFixed(3);
              V.bt.byMin = true;
            }
          }
          continue;
        }
        var spanTarget = V.bt._target;
        for (var sk = fi + 1; sk < ni; sk++) spanTarget = Math.max(spanTarget, flat[sk].bt._autoTarget || ADAPTIVE_PAUSES.bridge);
        if (V.rs === W.rs) {
          var silSum = 0;
          for (var sm = fi + 1; sm < ni; sm++) silSum += flat[sm].bt.dur;
          var curSpan = V.bt._postVoice + silSum + W.bt.lead;
          var miss = spanTarget - (TIMING.edgePad + curSpan);
          if (miss > 1e-6) {
            V.bt._postVoice += miss;
            V.bt.dur += miss;
            var accT = 0;
            V.rs.beats.forEach(function (xb) { xb.start = accT; accT += xb.dur; });
            V.rs.t = accT;
            V.rs.dur = Math.max(V.rs.sh.min || TIMING.min, V.rs.t + V.rs.endHold);
            V.rs.hold = V.rs.dur - V.rs.t;
            curSpan += miss;
          }
          V.bt.targetHeard = spanTarget;
          V.bt.heardGap = +(TIMING.edgePad + curSpan).toFixed(3);
        } else {
          var crossSpan = V.bt._postVoice;
          for (var vm = V.bt.m + 1; vm < V.rs.beats.length; vm++) crossSpan += V.rs.beats[vm].dur;
          crossSpan += V.rs.hold;
          for (var ri = V.rs.i + 1; ri < W.rs.i; ri++) crossSpan += rawShots[ri].dur;
          for (var wm = 0; wm < W.bt.m; wm++) crossSpan += W.rs.beats[wm].dur;
          crossSpan += W.bt.lead;
          var crossMiss = spanTarget - (TIMING.edgePad + crossSpan);
          if (crossMiss > 1e-6) {
            V.rs.endHold = V.rs.hold + crossMiss;
            V.rs.dur = Math.max(V.rs.sh.min || TIMING.min, V.rs.t + V.rs.endHold);
            V.rs.hold = V.rs.dur - V.rs.t;
            crossSpan += crossMiss;
          }
          for (var rj = V.rs.i; rj < W.rs.i; rj++) {
            if (rawShots[rj].dur - (rawShots[rj].t + rawShots[rj].endHold) > 1e-6) { V.bt.byMin = true; break; }
          }
          V.bt.targetHeard = spanTarget;
          V.bt.heardGap = +(TIMING.edgePad + crossSpan).toFixed(3);
        }
      }
    }

    /* Pass 3: finalize shot start/off and scene events */
    var at = 0, shots = [];
    rawShots.forEach(function (rs) {
      var last = rs.runObj, i = rs.i, csh = L.shots[i], cueOff = !!csh.card || csh.cue === false || (L.cue === false && csh.cue !== true);
      var s = { i: i, id: rs.id, scene: rs.scene, run: last.k, off: last.len, start: at, dur: rs.dur, hold: rs.hold, beats: rs.beats };
      last.shots.push(i); last.len += rs.dur;
      rs.beats.forEach(function (bt) {
        var b = bt.b, te = s.off + bt.start, base = { t: te, i: i, m: bt.m };
        if (b.hide.length) last.ev.push(Object.assign({ kind: 'hide', keys: b.hide }, base));
        if (b.show.length) last.ev.push(Object.assign({ kind: 'show', keys: b.show }, base));
        if (b.hasFocus) last.ev.push(Object.assign({ kind: 'focus', keys: b.focus }, base));
        if (b.cam) last.ev.push(Object.assign({ kind: 'cam', cam: b.cam }, base));
        b.set.forEach(function (x) { last.ev.push(Object.assign({ kind: 'set', key: x.key, to: x.to, over: x.over, as: x.as, after: x.after }, base)); });
        if (b.hide.length || b.show.length || (b.hasFocus && b.focus)) last.legacy = false;
        /* cue events: the mark sets off CUE.lead s before the voice (the beat's voice starts bt.lead after the beat).
           A beat's name always draws; false turns it off; else a focus change moves it, unless the film or shot is off */
        var aStart = te + (bt.lead || 0) - CUE.lead, ce = null;
        if (typeof b.cue === 'string' && !csh.card) ce = { t: aStart, target: { name: b.cue } };
        else if (b.cue === false) ce = { t: aStart, target: null };
        else if (cueOff) { if (bt.m === 0) ce = { t: te, target: null }; }
        else if (b.hasFocus) ce = { t: aStart, target: b.focus ? { keys: b.focus } : null };
        if (ce) {
          var ct = Math.max(ce.t, last.cueT == null ? 0 : last.cueT + 0.02, s.off);   /* never in the shot before */
          last.cueT = ct;
          last.ev.push({ kind: 'cue', t: ct, i: i, m: bt.m, target: ce.target });
        }
      });
      shots.push(s);
      at += rs.dur;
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
      return { i: s.i, id: s.id, scene: s.scene, run: s.run, card: !!sh.card, allow: sh.allow || [], min: sh.min || null, think: sh.think || 0,
        say: s.beats.map(function (b) { return b.say; }).join(' '), sayWords: s.beats.reduce(function (a, b) { return a + b.words; }, 0),
        start: s.start, dur: s.dur, hold: s.hold, nb: s.beats.length,
        beats: s.beats.map(function (b) {
          return { m: b.m, key: b.key, say: b.say, words: b.words, audio: b.audio, lead: b.lead, start: b.start, abs: s.start + b.start, dur: b.dur,
            acts: F.kit && F.kit.says ? F.kit.says(b.say) : [], pause: L.pace === 'legacy' ? legacyPauseOf(b.b) : b.b.pause,
            pauseName: b.b.pauseName || null, pauseTier: b.pauseTier || null, pauseSource: b.pauseSource || null,
            pauseNote: b.pauseNote || null, ignoredPause: b.ignoredPause || null, byMin: !!b.byMin,
            targetHeard: b.targetHeard, heardGap: b.heardGap,
            show: b.b.show, hide: b.b.hide, focus: b.b.hasFocus ? b.b.focus : undefined, cam: b.b.cam, set: b.b.set, allow: b.b.allow, cue: b.b.cue };
        }) };
    });
    return { id: L.id, name: L.name, theme: L.theme || null, voice: L.voice || null, speed: L.speed || null, pace: L.pace || 'adaptive', mode: L.mode || null, pronounce: L.pronounce || null, allow: L.allow || [], n: shots.length,
      series: L.series || null, part: L.part != null ? +L.part : null, use: L.use || [],
      nbeats: shots.reduce(function (a, s) { return a + s.nb; }, 0), total: tl.total, timing: TIMING, shots: shots };
  };

  /* ------------------------------------------------------------------ eased tracks */
  /* value at T of a number (or array) that starts at init and moves to each change's `to` from its t over its dur,
     by its law (default ease). A change that has not started yet (a `set` with `after`) is skipped until it does. */
  function lerpV(a, b, k) { return Array.isArray(a) ? a.map(function (v, j) { return v + (b[j] - v) * k; }) : a + (b - a) * k; }
  function track(init, changes, T, settle) {
    var from = init, to = init, t0 = -1e9, d = 1, law = ease;
    for (var j = 0; j < changes.length; j++) {
      var c = changes[j];
      if (!settle && c.t > T + 1e-9) continue;
      var cur = settle ? to : lerpV(from, to, law((c.t - t0) / d));
      from = cur; to = c.to; t0 = c.t; d = Math.max(1e-6, c.dur); law = c.law || ease;
    }
    return settle ? to : lerpV(from, to, law((T - t0) / d));
  }

  /* the scene state at (shot i, time T in the shot); upto = beat index for a settled beat still */
  function stateOf(L, Th, tl, i, T, upto, settle, noCam, camRest) {
    var s = tl.shots[i], run = tl.runs[s.run], Trun = s.off + T;
    var j = i;
    while (j > 0 && tl.shots[j - 1].run === s.run && L.shots[j - 1].draw === L.shots[i].draw) j--;
    var evs = run.ev.filter(upto != null ? function (e) { return e.i < i || (e.i === i && e.m <= upto); } : function (e) { return e.t <= Trun + 1e-9; });
    var focus = null, hasFocusEv = false;
    evs.forEach(function (e) { if (e.kind === 'focus') { focus = e.keys; hasFocusEv = true; } });
    var dim = Th.film && Th.film.dim != null ? +Th.film.dim : LIMIT.dim;
    var st = { run: run, shot: s, T: T, Trun: Trun, carryJ: j, carryT: j === i ? T : Trun - tl.shots[j].off, evs: evs, settle: settle, focus: focus, dim: dim, warnings: [] };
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
    st.litTarget = function (name, tie) { return !focus || lights(focus, name, tie) ? 1 : 0; };
    st.lit = function (name, tie) {
      var ch = [];
      evs.forEach(function (e) { if (e.kind === 'focus') ch.push({ t: e.t, to: !e.keys || lights(e.keys, name, tie) ? 1 : 0, dur: EASE.focus }); });
      return track(1, ch, Trun, settle);
    };
    st.v = function (key, init) {
      var ch = [];
      evs.forEach(function (e) { if (e.kind === 'set' && e.key === key) ch.push({ t: e.t + (e.after || 0), to: e.to, dur: e.over, law: LAWS[e.as] }); });
      if (ch.length > 1) ch.sort(function (a, b) { return a.t - b.t; });      /* a delayed change may start after a later beat's */
      return track(+init, ch, Trun, settle);
    };
    var curM = upto != null ? upto : 0;
    if (upto == null) for (var k = 0; k < s.beats.length; k++) if (s.beats[k].start <= T + 1e-9) curM = k;
    st.curM = curM;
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
        if (!bb) { if (e.i === i && e.m === curM) st.warnings.push({ rule: 'camMissing', on: c.keys.join(','), note: 'no drawn part has that name' }); tgt = prev; }
        else {
          var z = c.z != null ? c.z : Math.min((c.fit || 0.6) * F.W / Math.max(1, bb.w), (c.fit || 0.6) * F.H / Math.max(1, bb.h));
          tgt = [bb.x + bb.w / 2, bb.y + bb.h / 2, clamp(z, LIMIT.zMin, LIMIT.zMax)];
        }
      }
      ch.push({ t: e.t, to: tgt, dur: EASE.cam }); prev = tgt;
    });
    var cam = track([CX, CY, 1], ch, Trun, settle || camRest);      /* camRest: the camera where the current beat puts it */
    st.cam = { x: cam[0], y: cam[1], z: cam[2], target: prev };
    return st;
  }
  /* focus keys light a part by its own name, or (tie) by the name of the thing it is tied to: the tie name or a child
     of it in focus ("hero:arm" lights a tie "hero"), or a parent of it ("hero" lights a tie "hero:arm") */
  function lights(keys, name, tie) {
    if (matchesAny(name, keys)) return true;
    if (!tie) return false;
    for (var i = 0; i < keys.length; i++) if (matches(keys[i], tie) || matches(tie, keys[i])) return true;
    return false;
  }
  F.filmLights = lights;
  /* c.carry: ease-out glide from fromBox to toBox. A box is { x, y, w, h } (or [x, y, w, h], or { cx, cy }).
     dx, dy, k = the shift and scale to apply to a thing drawn at toBox; x, y, w, h, cx, cy = the box in between. */
  function boxOf(b, where) {
    if (Array.isArray(b)) b = { x: b[0], y: b[1], w: b[2], h: b[3] };
    if (!b || typeof b !== 'object') throw new Error(where + ': needs boxes { x, y, w, h } or { cx, cy }');
    var w = b.w != null ? +b.w : 0, h = b.h != null ? +b.h : 0;
    var cx = b.cx != null ? +b.cx : +b.x + w / 2, cy = b.cy != null ? +b.cy : +b.y + h / 2;
    if (!isFinite(cx) || !isFinite(cy)) throw new Error(where + ': a box has no x, y (or cx, cy)');
    return { w: w, h: h, cx: cx, cy: cy };
  }
  F.filmCarry = function (from, to, q) {
    var a = boxOf(from, 'c.carry'), b = boxOf(to, 'c.carry'), u = clamp(q == null ? 1 : +q || 0, 0, 1), e = 1 - Math.pow(1 - u, 3);
    var size0 = Math.max(a.w, a.h), size1 = Math.max(b.w, b.h), k0 = size0 > 0 && size1 > 0 ? size0 / size1 : 1;
    var k = k0 + (1 - k0) * e, dx = (a.cx - b.cx) * (1 - e), dy = (a.cy - b.cy) * (1 - e);
    var cx = b.cx + dx, cy = b.cy + dy, w = b.w * k, h = b.h * k;
    var tf = Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6 && Math.abs(k - 1) < 1e-6 ? null
      : 'translate(' + cx.toFixed(2) + ' ' + cy.toFixed(2) + ') scale(' + k.toFixed(5) + ') translate(' + (-b.cx).toFixed(2) + ' ' + (-b.cy).toFixed(2) + ')';
    return { dx: dx, dy: dy, k: k, e: e, x: cx - w / 2, y: cy - h / 2, w: w, h: h, cx: cx, cy: cy, transform: tf };
  };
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

  /* ------------------------------------------------------------------ the cue */
  /* what each part and spot looks like to the cue at the settled end of beat m (cached per page). A footprint is
     { cls, shapes, box, single, size, name }; a box shape with rule: true prints as an underline:
       text    a part that drew only text (no line, no fill), on 1 to 3 lines: one rule box per line, KaTeX inset by
               0.13 x size top and bottom but never into its ink (+ 0.03 x size air below), no padding
       stroke  1 to 6 open lines and no fill (a shaft inside its arrow's full path dropped): each line as a fat
               round-capped stroke (w + 28), and a name drawn in the same part as an underline
       null    a figure: any fill, any closed outline, a kit call that says so (S.cueRegion, L.axes), over 3 text lines
               or over 6 lines. It gets no mark of its own (lit is enough; L.term has its own bar)
     Spots: a box from a text call (kind 'text') is text (an underline), another box a region (a box wash), points or
     { pts, w } a stroke; S.spot(name, v, { as }) can say which. Only a spot gets a box wash. */
  var CUEM = {};
  function padB(b, p) { return F.geo.box(b.x - p, b.y - p, b.w + 2 * p, b.h + 2 * p); }
  function lineBoxes(list) {
    var lines = [];
    list.forEach(function (b) {
      for (var j = 0; j < lines.length; j++) {
        var l = lines[j], ov = Math.min(l.y + l.h, b.y + b.h) - Math.max(l.y, b.y);
        if (ov > 0.5 * Math.min(l.h, b.h) && Math.max(l.x, b.x) - Math.min(l.x + l.w, b.x + b.w) <= Math.min(l.h, b.h)) { lines[j] = union(l, b); return; }
      }
      lines.push(F.geo.box(b.x, b.y, b.w, b.h));
    });
    return lines.sort(function (a, b) { return a.y - b.y; });
  }
  /* a text box to underline: KaTeX inset by CUE.mathInset x size, but never into its measured ink (inkY, inkB) */
  function mathBox(bb, math, size) {
    if (!math || !size) return F.geo.box(bb.x, bb.y, bb.w, bb.h);
    var ins = CUE.mathInset * size, top = bb.y + ins, bot = bb.y + bb.h - ins;
    if (bb.inkB != null) { top = Math.min(top, bb.inkY); bot = Math.max(bot, bb.inkB + CUE.mathAir * size); }
    return F.geo.box(bb.x, top, bb.w, Math.max(2, bot - top));
  }
  /* strict 1-underline filter: Greek math variables count as variable letters; LaTeX commands and \begin/\end/\text/\operatorname are stripped */
  var GREEK_RX = /\\(alpha|beta|gamma|delta|(?:var)?epsilon|zeta|eta|(?:var)?theta|iota|kappa|lambda|mu|nu|xi|(?:var)?pi|(?:var)?rho|(?:var)?sigma|tau|upsilon|(?:var)?phi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Upsilon|Phi|Psi|Omega)(?![A-Za-z])/;
  function hasMathLetter(tex) {
    var s = String(tex || '');
    if (GREEK_RX.test(s)) return true;
    s = s.replace(/\\(?:begin|end|text|operatorname)\{[^}]*\}/g, '').replace(/\\[A-Za-z]+/g, '');
    return /[A-Za-z]/.test(s);
  }
  function strictEqSubOK(tex, size, boxW) {
    return size != null && size < PLATE.minGlyph && boxW <= 6 * size && hasMathLetter(tex);
  }
  function partFoot(S, p) {
    var tbs = [], size = null, k, eqN = 0;
    for (k = p.t0; k < p.t1; k++) {
      var tx = S.texts[k];
      if (tx.hero) continue;
      var mb = mathBox(tx.bb, tx.math, tx.size);
      if (!(tx.math && tx.eqPart && strictEqSubOK(tx.str, tx.size, mb.w))) continue;
      if (++eqN > 1) { tbs = []; break; }
      tbs.push(mb);
      size = size == null ? tx.size : Math.min(size, tx.size);
    }
    var raw = (S.cuePaths || []).slice(p.cp0 || 0, p.cp1 || 0), forced = raw.some(function (q) { return q.region; });
    if (forced || raw.some(function (q) { return q.closed; })) return null;
    var paths = raw.map(function (q) { return { pts: q.pts, w: q.w, bb: F.geo.bbox(q.pts), len: F.geo.len(q.pts) }; });
    var fills = 0;
    for (k = p.fl0; k < p.fl1; k++) if (S.fills[k] && S.fills[k].cue !== false) fills++;
    if (fills || paths.length) return null;   /* solid shapes & >= 8 px strokes get Fitted Plates; thin lines get no mark */
    var lines = (tbs.length ? lineBoxes(tbs) : []).map(function (b) { return { type: 'box', box: b, rule: true }; });
    if (lines.length === 1) return { cls: 'text', shapes: lines, size: size };
    return null;
  }
  function spotFoot(sp, raw) {
    var v = sp.v, as = sp.as;
    if (!raw && v && v.hero) return null;
    if (Array.isArray(v) && v.length && Array.isArray(v[0])) v = { pts: v, w: 8 };
    if (v && v.pts) return { cls: 'stroke', shapes: [{ type: 'line', pts: v.pts, w: (v.w || 8) + CUE.strokePad, lw: v.w || 8 }], size: sp.size };
    if (Array.isArray(v)) v = { x: v[0], y: v[1], w: v[2], h: v[3] };
    if (!v || v.w == null || !isFinite(+v.x + +v.y + +v.w + +v.h)) return null;
    var cls = as || (v.kind === 'text' ? 'text' : 'region'), size = sp.size != null ? sp.size : v.size, b = F.geo.box(+v.x, +v.y, +v.w, +v.h);
    if (cls === 'text') b = mathBox(v.inkB != null ? v : b, sp.math || v.math, size);
    if (!raw && cls === 'text' && !(sp.eqPart && strictEqSubOK(sp.tex, size, b.w))) return null;
    cls = cls === 'stroke' ? 'region' : cls;
    return { cls: cls, shapes: [{ type: 'box', box: b, rule: cls === 'text' }], size: size != null ? size : null };
  }
  function measureCue(L, Th, tl, i, m) {
    var key = L.id + '|' + Th.id + '|' + tl.sig + '|' + i + '|' + m;
    if (CUEM[key]) return CUEM[key];
    var s = tl.shots[i], b = s.beats[m], T = m === s.beats.length - 1 ? s.dur : b.start + b.dur;
    var r = render(L, Th, tl, i, { T: T, upto: m, settle: true, measure: true }), S = r.S, out = { parts: {}, spots: {}, termLit: false };
    function shown(name) { return !name || r.st.vis(name).vis; }
    function since(name) { var v = name ? r.st.vis(name) : null; return v && v.vis && v.revealT != null ? v.revealT : -1e9; }   /* run time the part's reveal began */
    var inParts = {};
    r.rec.parts.forEach(function (p) {
      for (var k = p.t0; k < p.t1; k++) inParts[k] = p;
      var f = partFoot(S, p);   /* a figure part (null) stays known, with no footprint, so it never reads as 'missing' */
      var e = out.parts[p.name] || (out.parts[p.name] = { list: [], tie: p.tie, vis: shown(p.name), revealT: since(p.name) });
      if (f) e.list.push(f);
    });
    for (var tk = r.rec.c0; tk < r.rec.c1; tk++) {
      if (!S.texts[tk] || !S.texts[tk].term) continue;
      var tp = inParts[tk];
      if (!tp || (shown(tp.name) && r.st.litTarget(tp.name, tp.tie))) { out.termLit = true; break; }
    }
    Object.keys(S.spots || {}).forEach(function (nm) { var sp = S.spots[nm], f = spotFoot(sp); if (f) { f.vis = shown(sp.part); f.revealT = since(sp.part); out.spots[nm] = f; } });
    CUEM[key] = out;
    return out;
  }
  function shapesBox(shapes) {
    var bb = null;
    shapes.forEach(function (sh) {
      if (sh.type === 'box') bb = union(bb, sh.box);
      else { var q = F.geo.bbox(sh.pts); bb = union(bb, padB(F.geo.box(q.x, q.y, q.w, q.h), sh.w / 2)); }
    });
    return bb;
  }
  /* the footprint of a cue event (its target at the settled end of beat e.m of shot e.i), or null (no cue). Each lit
     part prints its own mark (rules merged per line); a figure part adds none. why: 'missing' (no such name drawn),
     'figure' (only figure parts), 'area' (a spot's box wash over CUE.area, or an underline / stroke wash over
     CUE.lineArea of the frame), 'many' (more than 2 parts, 3 rule lines or 6 strokes). Cached per (beat, target, caps). revealT = the latest
     run time a part under it began to appear (a cue never starts before CUE.revealLag after that) */
  var CUEF = {};
  function cueFoot(L, Th, tl, e, why) {
    if (!e || !e.target) return null;
    var key = L.id + '|' + Th.id + '|' + tl.sig + '|' + e.i + '|' + e.m + '|' + JSON.stringify(e.target) + '|' + CUE.area + '|' + CUE.lineArea + '|' + CUE.maxParts;
    var hit = CUEF[key];
    if (!hit) hit = CUEF[key] = cueFoot1(L, Th, tl, e);
    if (why) Object.assign(why, hit.why);
    return hit.f;
  }
  function cueFoot1(L, Th, tl, e) {
    var why = {}, res = { why: why, f: null };
    var M = measureCue(L, Th, tl, e.i, e.m), tg = e.target, list = [], one = tg.name || (tg.keys && tg.keys.length === 1 ? tg.keys[0] : null), revealT = -1e9;
    var usedSpot = false, names = [];
    if (one && M.spots[one] && M.spots[one].vis) { usedSpot = true; list = [M.spots[one]]; revealT = M.spots[one].revealT; }      /* a spot by its exact name first, then parts */
    else {
      var keys = tg.keys || [tg.name];
      names = Object.keys(M.parts).filter(function (nm) { return matchesAny(nm, keys) && M.parts[nm].vis && !M.parts[nm].tie; });
      if (!names.length) { why.missing = true; return res; }
      var tops = []; names.forEach(function (nm) { var tp = topOf(nm); if (tops.indexOf(tp) < 0) tops.push(tp); });
      if (tops.length > CUE.maxParts) { why.many = true; return res; }
      names.forEach(function (nm) { list = list.concat(M.parts[nm].list); revealT = Math.max(revealT, M.parts[nm].revealT); });
    }
    if (!list.length) { why.figure = true; return res; }
    var shapes = [], size = null;
    list.forEach(function (f) { shapes = shapes.concat(f.shapes); if (f.size != null) size = size == null ? f.size : Math.min(size, f.size); });
    var rules = shapes.filter(function (q) { return q.rule; }), rest = shapes.filter(function (q) { return !q.rule; });
    rules = lineBoxes(rules.map(function (q) { return q.box; })).map(function (b) { return { type: 'box', box: b, rule: true }; });
    if (rules.length > CUE.maxLines || rest.filter(function (q) { return q.type === 'line'; }).length > CUE.maxStrokes) { why.many = true; return res; }
    shapes = rest.concat(rules);
    var cls = rest.some(function (q) { return q.type === 'line'; }) ? 'stroke' : rest.length ? 'region' : 'text';
    if (cls === 'text' && (M.termLit || rules.length !== 1 || list.length !== 1 || (!usedSpot && names.length !== 1) || !size || rules[0].box.w > 6 * size)) {
      why[M.termLit ? 'term' : 'many'] = true;
      return res;
    }
    var bb = shapesBox(shapes);
    if (!bb || bb.w * bb.h > (cls === 'region' ? CUE.area : CUE.lineArea) * F.W * F.H) { why.area = true; return res; }
    var single = shapes.length === 1 && shapes[0].type === 'box';
    res.f = { cls: cls, shapes: shapes, box: single ? shapes[0].box : bb, single: single, size: size, name: tg.name || (tg.keys || []).join(','), revealT: revealT };
    return res;
  }
  /* two footprints print the same mark (within 1 px) */
  function sameFoot(a, b) {
    if (!a || !b) return !a && !b;
    if (a.cls !== b.cls || a.shapes.length !== b.shapes.length) return false;
    function near(p, q) { return Math.abs(p.x - q.x) <= 1 && Math.abs(p.y - q.y) <= 1 && Math.abs(p.w - q.w) <= 1 && Math.abs(p.h - q.h) <= 1; }
    return a.shapes.every(function (sa, j) {
      var sb = b.shapes[j];
      if (sa.type !== sb.type) return false;
      return sa.type === 'box' ? near(sa.box, sb.box) : near(F.geo.bbox(sa.pts), F.geo.bbox(sb.pts)) && Math.abs(sa.w - sb.w) <= 1;
    });
  }
  function lerpBox(a, b, k) { return F.geo.box(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.w + (b.w - a.w) * k, a.h + (b.h - a.h) * k); }
  /* glide only between two single boxes of one class (underline to underline, wash to wash), near and of like shape;
     the same target moving or growing (same: true) glides whatever the distance or shape, as the thing itself does */
  function glideOK(a, b, same) {
    if (!a || !b || !a.single || !b.single || a.cls !== b.cls) return false;
    if (same) return true;
    var A = a.box, B = b.box, d = Math.hypot(A.cx - B.cx, A.cy - B.cy), ra = A.w / Math.max(1, A.h), rb = B.w / Math.max(1, B.h);
    return d <= CUE.far && Math.max(ra / rb, rb / ra) <= CUE.flip;
  }
  /* the cue's moves up to this frame: one per cue event, then one per later beat (up to now, before the next event)
     where the same target's footprint moved or changed size (a set slid or grew it); a beat that leaves it where it
     was adds none, so a resting mark stays at rest. A move never starts before CUE.revealLag after a part under it
     began to appear (a cue on a part revealed in its own beat enters with the part, never on blank paper). A move by
     a set travels as long as that set runs (at least CUE.travel). */
  function cueMoves(L, Th, tl, st) {
    var evs = st.evs.filter(function (e) { return e.kind === 'cue'; }).sort(function (a, b) { return a.t - b.t; });
    var out = [], curI = st.shot.i, curM = st.curM == null ? 0 : st.curM, run = st.run;
    function add(t, f, mv) {
      if (f && f.revealT > -1e8) t = Math.max(t, f.revealT + CUE.revealLag);
      if (out.length) t = Math.max(t, out[out.length - 1].t + 0.02);
      mv.t = t; mv.foot = f; out.push(mv);
    }
    /* the set of beat (si, mm) that ends last: the move starts with it, lasts as long and keeps its time law */
    function setOf(si, mm) {
      var best = null;
      run.ev.forEach(function (e) { if (e.kind === 'set' && e.i === si && e.m === mm && (!best || (e.after || 0) + (e.over || 0) > (best.after || 0) + (best.over || 0))) best = e; });
      return best;
    }
    evs.forEach(function (e, j) {
      var f = cueFoot(L, Th, tl, e), nx = evs[j + 1];
      add(e.t, f, { travel: CUE.travel, same: false });
      if (!f) return;
      var si = e.i, mm = e.m, prev = f;
      for (;;) {
        mm++;
        if (mm >= tl.shots[si].beats.length) { si++; mm = 0; if (si > curI || !tl.shots[si] || tl.shots[si].run !== tl.shots[curI].run) break; }
        if (si > curI || (si === curI && mm > curM)) break;
        if (nx && (si > nx.i || (si === nx.i && mm >= nx.m))) break;
        var g = cueFoot(L, Th, tl, { i: si, m: mm, target: e.target });
        if (sameFoot(prev, g)) continue;
        var s2 = tl.shots[si], se = setOf(si, mm);
        add(s2.off + s2.beats[mm].start + (se ? se.after || 0 : 0), g, se ? { travel: Math.max(CUE.travel, se.over || 0), law: LAWS[se.as] || ease, same: !!g } : { travel: CUE.travel, same: !!g });
        prev = g;
        if (!g) break;
      }
    });
    return out;
  }
  /* the cue of this frame: the look draws it (Th.film.cue(S, state)) in a <g class="cue"> under every part of the shot.
     state = { mode: appear | glide | fade | out, from: { foot, box, age } | null, to: footprint | null, box (the travelling
     box), t (s since this cue move), u (travel 0..1), e (eased), land (s since landing), travel, size }; every footprint
     has cls 'text' | 'stroke' | 'region' */
  function drawCue(L, Th, tl, S, st, sh) {
    if (sh.card || !Th.film || typeof Th.film.cue !== 'function') return null;
    var T = st.Trun, mv = cueMoves(L, Th, tl, st).filter(function (x) { return x.t <= T + 1e-9; });
    if (!mv.length) return null;
    var foots = mv.map(function (x) { return x.foot; }), glide = mv.map(function (x, j) { return j > 0 && glideOK(foots[j - 1], x.foot, x.same); });
    function boxAt(j, t) {
      var f = foots[j];
      if (!f) return null;
      if (!glide[j]) return f.box;
      var from = boxAt(j - 1, mv[j].t), u = clamp((t - mv[j].t) / mv[j].travel, 0, 1);
      return from ? lerpBox(from, f.box, mv[j].law ? mv[j].law(u) : 1 - Math.pow(1 - u, 3)) : f.box;   /* a set's move keeps the set's law */
    }
    var k = mv.length - 1, cur = mv[k], f1 = foots[k], f0 = k > 0 ? foots[k - 1] : null, tt = T - cur.t, u = clamp(tt / cur.travel, 0, 1);
    var from = f0 ? { foot: f0, box: boxAt(k - 1, cur.t), age: cur.t - mv[k - 1].t, cls: f0.cls } : null;
    var mode = !f1 ? (from ? 'out' : 'none') : !from ? 'appear' : glide[k] ? 'glide' : 'fade';
    if (mode === 'none' || (mode === 'out' && tt >= cur.travel)) return null;
    var state = { mode: mode, from: from, to: f1, cls: f1 ? f1.cls : null, t: tt, u: u, e: 1 - Math.pow(1 - u, 3), land: tt - cur.travel, travel: cur.travel,
      box: f1 ? boxAt(k, T) : null, size: f1 ? f1.size : null, settle: st.settle };
    var g = S.push({ cls: 'cue' }), rs = S.seedScope('cue');
    try { S.quiet(function () { Th.film.cue(S, state); }); }
    finally { rs(); S.pop(); }
    if (!g.firstChild) { g.parentNode.removeChild(g); return null; }
    var bx = state.box || null;
    return { mode: mode, cls: state.cls, from: from ? from.cls : null, u: +u.toFixed(3), t: +tt.toFixed(3), name: f1 ? f1.name : null, move: cur.same,
      at: +cur.t.toFixed(3), box: bx ? [+bx.x.toFixed(1), +bx.y.toFixed(1), +bx.w.toFixed(1), +bx.h.toFixed(1)] : null };
  }
  /* the names a beat's cue can take in this frame (spots first, then parts) */
  function cueNames(S, rec) {
    var out = Object.keys(S.spots || {}).filter(function (nm) { var sp = S.spots[nm]; return !sp.part || rec.parts.some(function (p) { return p.name === sp.part && p.vis; }); });
    rec.parts.forEach(function (p) { if (p.vis && out.indexOf(p.name) < 0) out.push(p.name); });
    return out;
  }

  /* ------------------------------------------------------------------ c */
  function makeC(S, L, sh, s, st, o, rec, Th, tl) {
    var T = o.T, dur = s.dur, p = clamp(T / dur, 0, 1), settle = !!o.settle, measureMode = !!o.measure;
    var bi = o.upto != null ? o.upto : 0;
    if (o.upto == null) for (var k = 0; k < s.beats.length; k++) if (s.beats[k].start <= T + 1e-9) bi = k;
    var bt = s.beats[bi];
    var c = { p: p, t: T, dur: dur, i: s.i, n: L.shots.length, still: !!o.still, draft: !!o.draft, id: sh.id,
      beat: bi, nb: s.beats.length, bp: o.upto != null ? 1 : (bt.dur > 0 ? clamp((T - bt.start) / bt.dur, 0, 1) : 1), say: bt.say,
      now: st.Trun + (o.nowShift || 0) };          /* seconds on the scene's own clock: runs on through every beat and every shot of the scene */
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
    /* c.spot(name, box | [[x, y], ...] | { pts, w }, { as, size }): a named place the cue can aim at (not a part:
       nothing is lit by it). A box from a text call is a text place (underline), another box a region (wash) */
    c.spot = function (name, b, so) {
      so = so || {};
      if (so.as != null && ['text', 'stroke', 'region'].indexOf(so.as) < 0) throw new Error('c.spot("' + name + '"): as is \'text\', \'stroke\' or \'region\'');
      var pts = Array.isArray(b) && Array.isArray(b[0]) ? b : b && b.pts !== undefined ? b.pts : null;
      var good = pts ? Array.isArray(pts) && pts.length >= 2 && pts.every(function (q) { return Array.isArray(q) && isFinite(+q[0] + +q[1]); }) : !!spotFoot({ v: b, as: so.as, size: so.size }, true);
      if (!good)
        throw new Error('c.spot("' + name + '"): needs a box { x, y, w, h } (or [x, y, w, h]), points [[x, y], ...] or { pts, w }; got ' + JSON.stringify(b));
      S.spot(String(name), b, so);
      return b;
    };
    c.carry = function (from, to, q) {
      rec.carried = true;
      if (q == null) {
        if (settle) q = 1;
        else {
          var ct = st.carryT, si = s.i;
          if (!o.probeCarry && tl && st.carryJ < si) {
            tl._carryStart = tl._carryStart || {};
            var ck = s.run + ':' + st.carryJ + ':' + si;
            if (tl._carryStart[ck] == null) {
              var k0 = si;
              for (var kk = st.carryJ; kk < si; kk++) {
                if (render(L, Th, tl, kk, { T: 0, settle: false, measure: true, noBack: true, probeCarry: true }).rec.carried ||
                    render(L, Th, tl, kk, { T: tl.shots[kk].dur, settle: true, measure: true, noBack: true, probeCarry: true }).rec.carried) {
                  k0 = kk; break;
                }
              }
              tl._carryStart[ck] = k0;
            }
            var startK = tl._carryStart[ck];
            ct = startK === si ? st.T : st.Trun - tl.shots[startK].off;
          }
          q = clamp(ct / EASE.cam, 0, 1);
        }
      }
      var cr = F.filmCarry(from, to, q);
      if (cr.transform !== null) c.gliding = (c.gliding || 0) + 1;   /* a thing is mid-glide in this frame: filmShot(...).carry, read by fable strip --moving */
      return cr;
    };
    c.since = function (name) {
      var v = st.vis(name);
      if (!v.vis) return -1;
      return settle ? 1e6 : st.Trun - v.revealT;
    };
    /* c.part(name, fn(q, S, c), { wipe, dur, tie }) */
    c.part = function (name, fn, po) {
      name = String(name);
      if (inPart) throw new Error('c.part("' + name + '") is inside c.part("' + inPart + '"): declare parts side by side; name a child "' + inPart + ':x"');
      po = po || {};
      var tie = po.tie != null ? String(po.tie) : null;
      if (tie === name) tie = null;
      var dur = po.dur != null ? +po.dur : EASE.dur, alpha = 1, q = 1, wipeK = 1, litT = 1, vis = true, fade = 1, revealT = null;
      if (!measureMode) {
        var v = st.vis(name), a;
        if (v.vis) {
          revealT = v.revealT;
          var since = st.Trun - v.revealT;
          q = settle ? 1 : ease(since / Math.max(1e-6, dur));
          a = po.wipe ? 1 : (settle ? 1 : ease(since / EASE.fade));
          if (po.wipe) wipeK = q;
        } else if (v.hideT != null && !settle && st.Trun - v.hideT < EASE.fade) { q = 1; a = 1 - ease((st.Trun - v.hideT) / EASE.fade); vis = false; }
        else return null;
        litT = st.litTarget(name, tie);
        fade = a;
        alpha = a * (st.dim + (1 - st.dim) * st.lit(name, tie));
      }
      var g = S.push({ cls: 'part', alpha: alpha < 0.9995 ? +alpha.toFixed(3) : null });
      g.setAttribute('data-part', name);
      var restore = S.seedScope(scope + '/part:' + name), saved = [curScope, path, counters, S.partName];
      curScope = scope + '/part:' + name; path = []; counters = [0]; inPart = name; S.partName = name;   /* kit calls register spots under it */
      var t0 = S.texts.length, s0 = S.strokes.length, g0 = S.solids.length, fl0 = S.fills ? S.fills.length : 0, cp0 = S.cuePaths ? S.cuePaths.length : 0, stop = S.track(), out, bb = null;
      try { out = fn(q, S, c); }
      finally { inPart = null; curScope = saved[0]; path = saved[1]; counters = saved[2]; S.partName = saved[3]; restore(); bb = stop(); S.pop(); }
      if (wipeK < 1 && po.wipe) clip(g, bb, wipeK, po.wipe);
      rec.parts.push({ name: name, top: topOf(name), box: bb, t0: t0, t1: S.texts.length, s0: s0, s1: S.strokes.length, g0: g0, g1: S.solids.length, fl0: fl0, fl1: S.fills ? S.fills.length : 0, cp0: cp0, cp1: S.cuePaths ? S.cuePaths.length : 0, alpha: alpha, fade: fade, lit: litT, vis: vis, tie: tie, revealT: revealT });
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

  /* ------------------------------------------------------------------ Fitted Plate attention system
     Prints a shifted copy in the other ink under every lit solid shape (>= 0.67 opacity, non-KO), thick solid stroke
     (>= 8 px, non-dashed), or text-only >= 66 px glyph (excluding hero L.num/L.card). Driven by the scene cue events:
       enter     slides out over PLATE.enterDur (0.30 s, easeOutCubic), never before revealT + CUE.revealLag
       continue  a part still lit by consecutive cue events holds full offset without re-entering
       exit      holds its offset and fades in place over EASE.focus (0.60 s) matching its part's dimming
     Two plate groups (pgOut, pgIn) sit under all g.part groups, each masked so a plated shape is always #000 in its own
     mask, unparted/full-ink shapes are #000, and transitioning neighbours mask by smoothstep of their part's light.
     Disjoint from drawCue (table/c.spot washes and the strict single underline). */
  var SVGNS = 'http://www.w3.org/2000/svg', SHAPES = 'path,circle,rect,line,polygon,polyline,ellipse';
  function svgEl(tag, attrs, parent) {
    var e = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { if (attrs[k] != null) e.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(e);
    return e;
  }
  function plateHost() {
    var h = document.getElementById('fb-plate-host');
    if (!h) {
      h = document.createElement('div'); h.id = 'fb-plate-host';
      h.style.cssText = 'position:absolute;left:0;top:0;width:1920px;height:1080px;overflow:hidden;visibility:hidden;pointer-events:none;z-index:-1';
      document.body.appendChild(h);
    }
    if (!document.getElementById('fb-plate-css')) {
      var st = document.createElement('style'); st.id = 'fb-plate-css';
      st.textContent = '.fb-kplate .frac-line, .fb-kplate .overline-line, .fb-kplate .underline-line { box-shadow: var(--kp-dx) var(--kp-dy) 0 var(--kp-col); }';
      document.head.appendChild(st);
    }
    return h;
  }
  function insideFO(el, stop) { for (var n = el.parentNode; n && n !== stop; n = n.parentNode) if (n.nodeName === 'foreignObject') return true; return false; }
  function inCue(el, stop) { for (var n = el.parentNode; n && n !== stop; n = n.parentNode) if (n.classList && n.classList.contains('cue')) return true; return false; }
  function skipOf(el, stop) { for (var n = el; n && n !== stop; n = n.parentNode) if (n.getAttribute && n.getAttribute('data-plate-skip')) return n.getAttribute('data-plate-skip'); return null; }
  function chainOf(el, stop) {
    var out = [];
    for (var n = el.parentNode; n && n !== stop; n = n.parentNode) if (n.getAttribute && (n.getAttribute('transform') || n.getAttribute('clip-path'))) out.unshift(n);
    return out;
  }
  function wrapChain(parent, chain) {
    var g = parent;
    chain.forEach(function (a) { g = svgEl('g', { transform: a.getAttribute('transform'), 'clip-path': a.getAttribute('clip-path') }, g); });
    return g;
  }
  function inkOpacity(el, part, isStroke) {
    var a = 1;
    for (var n = el; n && n !== part; n = n.parentNode) if (n.getAttribute && n.getAttribute('opacity') != null) a *= +n.getAttribute('opacity');
    var own = el.getAttribute(isStroke ? 'stroke-opacity' : 'fill-opacity');
    return own != null ? a * +own : a;
  }
  function dimmedIn(el, shotG) { for (var n = el.parentNode; n && n !== shotG; n = n.parentNode) if (n.getAttribute && n.getAttribute('opacity') != null) return true; return false; }
  function isStrokeEl(el) { var f = el.getAttribute('fill'), s = el.getAttribute('stroke'); return (f === 'none') && s && s !== 'none'; }
  function colorOf(el) { return String((isStrokeEl(el) ? el.getAttribute('stroke') : el.getAttribute('fill')) || '').toLowerCase(); }
  function isDashed(el) {
    if (el._fbDash) return true;
    var da = el.getAttribute('stroke-dasharray');
    return !!(da && da !== 'none');
  }

  function drawPlate(L, Th, tl, S, st, sh, rec, shotG) {
    if (sh.card) return null;
    var night = Th.kind === 'dark', C = F.color;
    var PINKC = String(Th.ink.a1).toLowerCase(), LINE = String(Th.ink.ink), KO = String(C.mix(Th.paper.color, '#000000', 0.029)).toLowerCase();
    var prgb = C.parse(Th.ink.a1), PINKRGB = 'rgb(' + prgb[0] + ', ' + prgb[1] + ', ' + prgb[2] + ')';
    var off = PLATE.off, opac = PLATE.opacity, dur = PLATE.enterDur, minG = PLATE.minGlyph, offLen = Math.hypot(off[0], off[1]) || 1;
    var info = { target: null, plated: 0, glyphs: 0, kept: false, why: null, keys: [], leaving: [] };
    function otherInk(c) { return (c === PINKC || c === PINKRGB) ? LINE : Th.ink.a1; }
    var cueG = null;
    Array.prototype.forEach.call(shotG.childNodes, function (k) { if (k.classList && k.classList.contains('cue') && !k.classList.contains('cue-plate')) cueG = k; });
    var T = st.Trun;

    var cevs = st.evs.filter(function (e) { return e.kind === 'cue'; }).sort(function (a, b) { return a.t - b.t; });
    var ce = cevs.length ? cevs[cevs.length - 1] : null;
    var SP = 'SPOT|';
    function oneOf(tg) { return tg.name || (tg.keys && tg.keys.length === 1 ? tg.keys[0] : null); }
    function spotOf(e) { var tg = e && e.target; if (!tg) return null; var one = oneOf(tg); return one && S.spots && S.spots[one] ? one : null; }
    function foOf(name) { var hit = null; Array.prototype.forEach.call(shotG.querySelectorAll('foreignObject[data-spot]'), function (f) { if (f.getAttribute('data-spot') === name) hit = f; }); return hit; }
    function partRec(name) { var hit = null; rec.parts.forEach(function (p) { if (p.name === name) hit = p; }); return hit; }
    function recOf(key) { return key.indexOf(SP) === 0 ? partRec((S.spots[key.slice(SP.length)] || {}).part) : partRec(key); }
    /* plate keys for a cue event, enforcing topOf(nm) <= LIMIT.topLit for active, continuing and leaving events alike */
    function keysOf(e, liveOnly, why) {
      var tg = e && e.target;
      if (!tg) return [];
      var sp = spotOf(e);
      if (sp) return foOf(sp) ? [SP + sp] : [];
      var keys = tg.keys || [tg.name], out = [], tops = [];
      rec.parts.forEach(function (p) {
        if (!p.tie && (!liveOnly || p.vis) && matchesAny(p.name, keys) && out.indexOf(p.name) < 0) {
          out.push(p.name);
          var tp = topOf(p.name);
          if (tops.indexOf(tp) < 0) tops.push(tp);
        }
      });
      if (tops.length > LIMIT.topLit) { if (why) why.many = true; return []; }
      return out;
    }
    function evHas(e, key) { return keysOf(e, false).indexOf(key) >= 0; }
    function startOf(key, j) {
      var k = j;
      while (k > 0 && evHas(cevs[k - 1], key)) k--;
      var t0 = cevs[k].t, p = recOf(key);
      if (p && p.revealT != null) t0 = Math.max(t0, p.revealT + CUE.revealLag);
      return t0;
    }
    function eAt(t0, t) { return st.settle ? 1 : easeOutCubic((t - t0) / dur); }
    function fadeOf(p) { return p ? (p.fade == null ? 1 : p.fade) : 1; }

    var plan = [], actWhy = {};
    var act = ce ? keysOf(ce, true, actWhy) : [];
    if (ce && ce.target) info.target = (oneOf(ce.target) || (ce.target.keys || []).join(','));
    if (actWhy.many) info.why = 'many';
    act.forEach(function (key) {
      var p = recOf(key), fd = fadeOf(p), e = eAt(startOf(key, cevs.length - 1), T);
      plan.push({ key: key, slideK: e, alphaK: fd, phase: 'in', e: e });
    });
    if (!st.settle) {
      var seen = {};
      act.forEach(function (k) { seen[k] = 1; });
      for (var j = cevs.length - 2; j >= 0; j--) {
        var exitT = cevs[j + 1].t;
        if (T - exitT > EASE.focus + 0.1) break;
        keysOf(cevs[j], false).forEach(function (key) {
          if (seen[key]) return;
          seen[key] = 1;
          var p = recOf(key);
          if (!p || fadeOf(p) < 0.01) return;
          var peak = easeOutCubic((exitT - startOf(key, j)) / dur), ff;
          if (p.lit === 0) { var fd = fadeOf(p); ff = fd > 1e-6 ? clamp((p.alpha / fd - st.dim) / Math.max(1e-6, 1 - st.dim), 0, 1) : 0; }
          else ff = 1 - ease((T - exitT) / EASE.focus);
          var q = { key: key, slideK: peak, alphaK: fadeOf(p) * ff, phase: 'out', e: ff };
          if (q.alphaK * opac > 0.004) { plan.push(q); info.leaving.push(key + ' ' + q.alphaK.toFixed(2)); }
        });
      }
    }
    info.kept = !!cueG;
    if (!plan.length) { info.why = info.why || (act.length ? 'no mark' : 'no target'); return info; }

    var host = plateHost();
    host.appendChild(S.svg);
    try {
      var shotInv = shotG.getCTM().inverse();
      var MEAS = new Map();
      function meas(el) {
        if (MEAS.has(el)) return MEAS.get(el);
        var m = shotInv.multiply(el.getCTM()), bb;
        try { bb = el.getBBox(); } catch (e) { bb = { x: 0, y: 0, width: 0, height: 0 }; }
        var pts = [[bb.x, bb.y], [bb.x + bb.width, bb.y], [bb.x, bb.y + bb.height], [bb.x + bb.width, bb.y + bb.height]].map(function (q) { return [m.a * q[0] + m.c * q[1] + m.e, m.b * q[0] + m.d * q[1] + m.f]; });
        var xs = pts.map(function (q) { return q[0]; }), ys = pts.map(function (q) { return q[1]; });
        var r = { x: Math.min.apply(null, xs), y: Math.min.apply(null, ys), k: Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) };
        r.w = Math.max.apply(null, xs) - r.x; r.h = Math.max.apply(null, ys) - r.y;
        MEAS.set(el, r);
        return r;
      }
      function partElOf(el) { for (var n = el; n && n !== shotG; n = n.parentNode) if (n.getAttribute && n.getAttribute('data-part')) return n; return null; }
      function fitted(el) {
        if (skipOf(el, shotG)) return false;
        var str = isStrokeEl(el), c = colorOf(el);
        if (c === KO) return false;
        if (el._fbDash || (str && isDashed(el))) return false;
        if (inkOpacity(el, partElOf(el), str) < PLATE.pale) return false;
        if (str && +el.getAttribute('stroke-width') * meas(el).k < PLATE.thin) return false;
        return true;
      }
      function textSize(el) { var ts = el.querySelector('tspan'), fs = +(ts ? ts.getAttribute('font-size') : el.getAttribute('font-size')) || 0; return fs * meas(el).k; }
      function foSize(el) { var d = el.firstChild; return (parseFloat(d && d.style.fontSize) || 0) * meas(el).k; }
      plan.forEach(function (q) {
        q.shapes = []; q.texts = []; q.fos = [];
        if (q.key.indexOf(SP) === 0) { var fo = foOf(q.key.slice(SP.length)); if (fo && !skipOf(fo, shotG) && foSize(fo) >= minG) q.fos.push(fo); return; }
        var real = [], texts = [], fos = [];
        Array.prototype.forEach.call(shotG.querySelectorAll('g.part'), function (g) {
          if (g.getAttribute('data-part') !== q.key) return;
          Array.prototype.forEach.call(g.querySelectorAll(SHAPES), function (el) {
            if (insideFO(el, g) || inCue(el, g)) return;
            if (el.getAttribute('fill') === 'none' && (!el.getAttribute('stroke') || el.getAttribute('stroke') === 'none')) return;
            if (!skipOf(el, shotG)) real.push(el);
          });
          Array.prototype.forEach.call(g.querySelectorAll('text'), function (el) { if (!insideFO(el, g) && !el._fbHero) texts.push(el); });
          Array.prototype.forEach.call(g.querySelectorAll('foreignObject'), function (el) { fos.push(el); });
        });
        if (real.length) q.shapes = real.filter(fitted);
        else {
          q.texts = texts.filter(function (el) { return !skipOf(el, shotG) && textSize(el) >= minG; });
          q.fos = fos.filter(function (el) { return !skipOf(el, shotG) && foSize(el) >= minG; });
        }
      });
      info.keys = plan
        .filter(function (q) { return q.shapes.length || q.texts.length || q.fos.length; })
        .map(function (q) { return q.key.replace(SP, 'spot:') + ' ' + q.phase + ' s' + q.slideK.toFixed(2) + ' a' + q.alphaK.toFixed(2); });

      var mpad = Math.max(PLATE.maskPad, Math.abs(off[0]) + Math.abs(off[1]) + 16);
      function partAlphaOf(pe) { var a = pe.getAttribute('opacity'); return a == null ? 1 : +a; }
      function lumOf(el) {
        if (!dimmedIn(el, shotG)) return '#000';
        var pe = partElOf(el);
        if (!pe) return null;
        for (var n = el.parentNode; n && n !== shotG; n = n.parentNode) if (n !== pe && n.getAttribute && n.getAttribute('opacity') != null && +n.getAttribute('opacity') < 0.9995) return null;
        var pa = partAlphaOf(pe);
        if (pa >= 0.9995) return '#000';
        var u = clamp((pa - st.dim) / Math.max(1e-6, 1 - st.dim), 0, 1);
        if (u <= 0.01) return null;
        if (el.nodeName !== 'text') {
          var str = isStrokeEl(el);
          if (colorOf(el) === KO || inkOpacity(el, pe, str) < PLATE.pale) return null;
          if (el._fbDash || (str && (isDashed(el) || +el.getAttribute('stroke-width') * meas(el).k < PLATE.thin))) return null;
        }
        var s = u * u * (3 - 2 * u), v = Math.round(255 * (1 - s));
        return v >= 255 ? null : 'rgb(' + v + ',' + v + ',' + v + ')';
      }
      function blackCopy(root, el, lum) {
        var cp = el.cloneNode(true);
        ['opacity', 'fill-opacity', 'stroke-opacity', 'filter', 'mask'].forEach(function (a) { cp.removeAttribute(a); });
        if (el.nodeName === 'text') {
          [cp].concat(Array.prototype.slice.call(cp.querySelectorAll('tspan'))).forEach(function (t) { t.setAttribute('fill', lum); t.setAttribute('stroke', lum); t.setAttribute('stroke-width', '0.8'); t.setAttribute('stroke-linejoin', 'round'); });
        } else if (isStrokeEl(el)) cp.setAttribute('stroke', lum);
        else {
          cp.setAttribute('fill', lum);
          if (cp.getAttribute('stroke') && cp.getAttribute('stroke') !== 'none') cp.setAttribute('stroke', lum);
        }
        wrapChain(root, chainOf(el, shotG)).appendChild(cp);
      }
      var allIn = [];
      plan.forEach(function (q) { if (q.phase === 'in') allIn = allIn.concat(q.shapes, q.texts); });
      function phaseGroup(phase) {
        var qs = plan.filter(function (q) { return q.phase === phase && (q.shapes.length || q.texts.length || q.fos.length); });
        if (!qs.length) return null;
        var pg = svgEl('g', { 'class': 'cue cue-plate cue-plate-' + phase, opacity: opac });
        pg.style.mixBlendMode = night ? 'screen' : 'multiply';
        var inkG = {};
        function inkGroup(c) { var k = c === Th.ink.a1 ? 'P' : 'V'; if (!inkG[k]) inkG[k] = svgEl('g', { 'class': 'pp-' + k }, pg); return inkG[k]; }
        var own = new Set(), box = null;
        function grow(el) { var m = meas(el); var b = F.geo.box(m.x, m.y, m.w, m.h); box = box ? union(box, b) : b; }
        qs.forEach(function (q) {
          if (q.alphaK * opac <= 0.004) return;
          if (q.slideK > 0.001) {
            q.shapes.forEach(function (el) {
              var str = isStrokeEl(el), pc = otherInk(colorOf(el)), m = meas(el), dx, dy;
              if (str) { var len = Math.min(PLATE.strokeCap, 0.5 * +el.getAttribute('stroke-width') * m.k); dx = off[0] / offLen * len; dy = off[1] / offLen * len; }
              else { var f = clamp(Math.min(m.w, m.h) / PLATE.fitT, PLATE.fitMin, 1); dx = off[0] * f; dy = off[1] * f; }
              dx *= q.slideK; dy *= q.slideK;
              var cp = el.cloneNode(false);
              ['opacity', 'fill-opacity', 'stroke-opacity', 'filter', 'mask', 'style'].forEach(function (a) { cp.removeAttribute(a); });
              if (str) cp.setAttribute('stroke', pc);
              else { cp.setAttribute('fill', pc); if (cp.getAttribute('stroke') && cp.getAttribute('stroke') !== 'none') cp.setAttribute('stroke', pc); }
              var w = svgEl('g', { transform: Math.abs(dx) + Math.abs(dy) > 0.004 ? 'translate(' + dx.toFixed(2) + ' ' + dy.toFixed(2) + ')' : null, opacity: q.alphaK < 0.999 ? +q.alphaK.toFixed(3) : null }, inkGroup(pc));
              wrapChain(w, chainOf(el, shotG)).appendChild(cp);
              own.add(el); grow(el); info.plated++;
            });
            q.texts.forEach(function (el) {
              var sz = textSize(el) / (meas(el).k || 1), dx = PLATE.em[0] * sz * q.slideK, dy = PLATE.em[1] * sz * q.slideK;
              var cp = el.cloneNode(true);
              Array.prototype.forEach.call(cp.querySelectorAll('tspan'), function (t) { var f = String(t.getAttribute('fill') || '').toLowerCase(); t.setAttribute('fill', f === KO ? 'none' : otherInk(f)); if (t.getAttribute('stroke') && t.getAttribute('stroke') !== 'none') t.setAttribute('stroke', f === KO ? 'none' : otherInk(f)); });
              var w = svgEl('g', { transform: 'translate(' + dx.toFixed(2) + ' ' + dy.toFixed(2) + ')', opacity: q.alphaK < 0.999 ? +q.alphaK.toFixed(3) : null }, inkGroup(Th.ink.a1));
              wrapChain(w, chainOf(el, shotG)).appendChild(cp);
              own.add(el); grow(el); info.glyphs++;
            });
          }
          q.fos.forEach(function (fo) {
            var div = fo.firstChild, sz = parseFloat(div.style.fontSize) || 72;
            fo.setAttribute('width', +fo.getAttribute('width') + Math.ceil(PLATE.em[0] * sz + 4));
            fo.setAttribute('height', +fo.getAttribute('height') + Math.ceil(PLATE.em[1] * sz + 4));
            var dx = PLATE.em[0] * sz * q.slideK, dy = PLATE.em[1] * sz * q.slideK, a = opac * q.alphaK;
            if (a <= 0.004 || Math.hypot(dx, dy) < 0.5) return;
            var pc = otherInk(String(div.style.color || '').toLowerCase());
            var rgb = C.parse(pc), rgba = 'rgba(' + rgb.join(', ') + ', ' + (+a.toFixed(3)) + ')';
            div.classList.add('fb-kplate');
            div.style.setProperty('--kp-dx', dx.toFixed(2) + 'px'); div.style.setProperty('--kp-dy', dy.toFixed(2) + 'px'); div.style.setProperty('--kp-col', rgba);
            div.style.textShadow = dx.toFixed(2) + 'px ' + dy.toFixed(2) + 'px 0 ' + rgba;
            info.glyphs++;
          });
        });
        if (!pg.querySelector('*')) return null;
        if (box) {
          var id = 'fb-plate-mask-' + phase, mb = padB(box, mpad);
          var mask = svgEl('mask', { id: id, maskUnits: 'userSpaceOnUse', maskContentUnits: 'userSpaceOnUse', x: mb.x.toFixed(1), y: mb.y.toFixed(1), width: mb.w.toFixed(1), height: mb.h.toFixed(1) }, S.defs);
          svgEl('rect', { x: mb.x.toFixed(1), y: mb.y.toFixed(1), width: mb.w.toFixed(1), height: mb.h.toFixed(1), fill: '#fff' }, mask);
          var hard = new Set(own);
          if (phase === 'out') allIn.forEach(function (el) { hard.add(el); });
          Array.prototype.forEach.call(shotG.querySelectorAll(SHAPES + ',text'), function (el) {
            if (insideFO(el, shotG) || inCue(el, shotG)) return;
            if (el.nodeName !== 'text' && el.getAttribute('fill') === 'none' && (!el.getAttribute('stroke') || el.getAttribute('stroke') === 'none')) return;
            var lum = hard.has(el) ? '#000' : lumOf(el);
            if (lum) blackCopy(mask, el, lum);
          });
          pg.setAttribute('mask', 'url(#' + id + ')');
        }
        return pg;
      }
      var pgOut = phaseGroup('out'), pgIn = phaseGroup('in');
      var first = shotG.querySelector('g.part'), at = first;
      while (at && at.parentNode !== shotG) at = at.parentNode;
      [pgOut, pgIn].forEach(function (pg) { if (!pg || !pg.firstChild) return; if (at) shotG.insertBefore(pg, at); else shotG.appendChild(pg); });
      if (!info.plated && !info.glyphs) info.why = info.why || (info.kept ? 'underline' : 'no mark');
      return info;
    } finally { if (S.svg.parentNode === host) host.removeChild(S.svg); }
  }

  /* ------------------------------------------------------------------ one frame */
  function render(L, Th, tl, i, o) {
    var sh = L.shots[i], s = tl.shots[i], n = L.shots.length;
    F.look = Th.look || null;
    var st = stateOf(L, Th, tl, i, o.T, o.upto, !!o.settle, !!o.measure, !!o.camRest);
    F.look = Th.look || null;              /* again: a camera measure may have drawn in between */
    var meta = { film: L.name, shot: i + 1, n: n, mode: 'film', title: undefined, how: undefined };
    var S = F.stage({ theme: Th, seed: F.filmSeed(L), meta: meta, draft: !!o.draft }), warnings = st.warnings.slice();
    var rec = { parts: [], f0: 0, f1: 0, fs0: 0, fs1: 0, c0: 0, c1: 0, cs0: 0, cs1: 0, cg0: 0, cg1: 0, box: null };
    if (!o.measure && !o.noBack) {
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
    /* ghosts: what is drawn inside groups whose opacity (times every group around it) is under 0.05 is not linted
       (c.dim(0), a part that has not faded in yet). rec.ghost = [[t0, t1, s0, s1, g0, g1], ...] */
    var push0 = S.push, pop0 = S.pop, aStack = [1], gStart = null;
    rec.ghost = [];
    rec.alphaT = [[0, 1]];                /* [first text index, opacity] in drawing order: how solid each text is drawn */
    S.push = function (go) {
      var ga = aStack[aStack.length - 1] * (go && go.alpha != null && isFinite(+go.alpha) ? +go.alpha : 1);
      aStack.push(ga);
      rec.alphaT.push([S.texts.length, ga]);
      if (ga < 0.05 && !gStart) gStart = [S.texts.length, S.strokes.length, S.solids.length, aStack.length, S.fills ? S.fills.length : 0];
      return push0.apply(this, arguments);
    };
    S.pop = function () {
      if (gStart && aStack.length === gStart[3]) { rec.ghost.push([gStart[0], S.texts.length, gStart[1], S.strokes.length, gStart[2], S.solids.length, gStart[4], S.fills ? S.fills.length : 0]); gStart = null; }
      if (aStack.length > 1) aStack.pop();
      rec.alphaT.push([S.texts.length, aStack[aStack.length - 1]]);
      return pop0.apply(this, arguments);
    };
    var c = makeC(S, L, sh, s, st, o, rec, Th, tl);
    rec.c0 = S.texts.length; rec.cs0 = S.strokes.length; rec.cg0 = S.solids.length; rec.fc0 = S.fills.length;
    var stop = S.track(), rd = S.seedScope(st.run.scope);
    var shotG = S.push({ cls: 'shot', transform: tf });
    /* the cue first: its footprints come from measure renders of this shot, which must not run after the real draw
       (a draw may keep state of its own); its group is the first child of the shot group, under every part */
    try { if (!o.measure && !o.noCue) rec.cue = drawCue(L, Th, tl, S, st, sh); sh.draw(S, c); } finally { rd(); rec.box = stop(); S.pop(); S.push = push0; S.pop = pop0; }
    rec.c1 = S.texts.length; rec.cs1 = S.strokes.length; rec.cg1 = S.solids.length; rec.fc1 = S.fills.length;
    if (!o.measure && !o.noCue) {
      var rs0 = S.seedScope('plate');
      try { S.quiet(function () { rec.plate = drawPlate(L, Th, tl, S, st, sh, rec, shotG); }); }
      finally { rs0(); }
    }
    if (!o.measure) S.finish();
    return { L: L, S: S, st: st, c: c, rec: rec, warnings: warnings, s: s, sh: sh, tl: tl };
  }

  /* ------------------------------------------------------------------ lint of one drawn frame */
  function segHitsBox(x1, y1, x2, y2, rx0, ry0, rx1, ry1) {
    if (x1 > rx0 && x1 < rx1 && y1 > ry0 && y1 < ry1) return true;
    if (x2 > rx0 && x2 < rx1 && y2 > ry0 && y2 < ry1) return true;
    var dx = x2 - x1, dy = y2 - y1;
    if (dx === 0 && dy === 0) return false;
    var t0 = 0, t1 = 1, p = [-dx, dx, -dy, dy], q = [x1 - rx0, rx1 - x1, y1 - ry0, ry1 - y1];
    for (var i = 0; i < 4; i++) {
      if (p[i] === 0) { if (q[i] <= 0) return false; }
      else { var r = q[i] / p[i]; if (p[i] < 0) { if (r > t0) t0 = r; } else if (r < t1) t1 = r; }
    }
    return t0 < t1;
  }
  function frameLint(r, Th, opts) {
    var S = r.S, st = r.st, rec = r.rec, sh = r.sh, cam = st.cam, z = cam.z;
    var bt = r.s.beats[r.c.beat], floor = Math.max(LIMIT.floor, Th.floor || 0), safe = Th.safe, out = [], warn = r.warnings.slice();
    var allow = (r.L.allow || []).concat(sh.allow || [], bt.b.allow || []);
    function X(x) { return CX + (x - cam.x) * z; }
    function Y(y) { return CY + (y - cam.y) * z; }
    function scr(bb) { return F.geo.box(X(bb.x), Y(bb.y), bb.w * z, bb.h * z); }
    function ownerT(k) { for (var j = 0; j < rec.parts.length; j++) { var p = rec.parts[j]; if (k >= p.t0 && k < p.t1) return p; } return null; }
    function ownerS(k) { for (var j = 0; j < rec.parts.length; j++) { var p = rec.parts[j]; if (k >= p.s0 && k < p.s1) return p; } return null; }
    function alphaOf(k) { var v = 1; for (var j = 0; j < rec.alphaT.length && rec.alphaT[j][0] <= k; j++) v = rec.alphaT[j][1]; return v; }
    function ghost(k, a) { for (var j = 0; j < rec.ghost.length; j++) { var gh = rec.ghost[j]; if (k >= gh[a] && k < gh[a + 1]) return true; } return false; }
    var texts = [], strokes = [], k;
    for (k = rec.f0; k < rec.f1; k++) { var a = S.texts[k]; texts.push({ a: a, bb: a.bb, size: a.size, lit: true, furn: true }); }
    for (k = rec.c0; k < rec.c1; k++) {
      var b = S.texts[k], ow = ownerT(k);
      if ((ow && !ow.vis) || ghost(k, 0)) continue;
      texts.push({ a: b, bb: scr(b.bb), size: b.size * z, lit: ow ? !!ow.lit : true, furn: false, part: ow, key: (ow ? ow.name + '#' + (k - ow.t0) : '#' + (k - rec.c0)), solid: ow && ow.alpha > 1e-6 ? Math.min(1, alphaOf(k) / ow.alpha * (ow.fade == null ? 1 : ow.fade)) : alphaOf(k) });
    }
    for (k = rec.fs0; k < rec.fs1; k++) strokes.push({ P: S.strokes[k].pts, hw: S.strokes[k].w / 2, by: null, k: k });
    for (k = rec.cs0; k < rec.cs1; k++) {
      var ows = ownerS(k);
      if ((ows && !ows.vis) || ghost(k, 2)) continue;
      strokes.push({ P: S.strokes[k].pts.map(function (q) { return [X(q[0]), Y(q[1])]; }), hw: S.strokes[k].w / 2 * z, by: ows ? ows.name : null, top: ows ? ows.top : null, k: k });
    }
    /* the filled shapes of real things (L.figure, L.within, the window of an L.lens), in screen px */
    var solids = [];
    for (k = rec.cg0; k < rec.cg1; k++) {
      var sd = S.solids[k], owg = null;
      for (var gj = 0; gj < rec.parts.length; gj++) if (k >= rec.parts[gj].g0 && k < rec.parts[gj].g1) owg = rec.parts[gj];
      if ((owg && !owg.vis) || ghost(k, 4)) continue;
      solids.push({ P: sd.pts.map(function (q) { return [X(q[0]), Y(q[1])]; }), fig: sd.fig, by: owg ? owg.name : null, top: owg ? owg.top : null });
    }
    /* the plates words sit on (L.block and every kit call built on it), in screen px: textSpill */
    var plates = [];
    for (k = rec.fc0 || 0; k < (rec.fc1 || 0); k++) {
      var pf = S.fills[k], owf = null;
      if (!pf || !pf.rect) continue;
      for (var fj = 0; fj < rec.parts.length; fj++) if (k >= rec.parts[fj].fl0 && k < rec.parts[fj].fl1) owf = rec.parts[fj];
      if ((owf && !owf.vis) || ghost(k, 6)) continue;
      plates.push(scr(pf));
    }
    function inPoly(P, x, y) {
      var c = false;
      for (var i = 0, j = P.length - 1; i < P.length; j = i++)
        if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
      return c;
    }
    var all = opts.only ? null : true;
    /* opts.cross (the samples inside a motion):
       - a text against a line or a figure counts only between different top-level parts (letters sliding through
         their own frame are the design);
       - a text against a text counts between any two different parts (row:1 over row:2), never inside one part (a sign
         flipping onto its number), and not a clone on its source (the same string, same top-level part: a copy that
         peels off its row). filmBeatLint keeps it only when both are printed solid (LIMIT.solid). */
    function same(pt, top) { return !!(opts.cross && pt && top && pt.top === top); }
    function samePart(ta, tb) { var pa = ta.part, pb = tb.part; return !!(opts.cross && pa && pb && (pa.name === pb.name || (pa.top === pb.top && ta.a.str === tb.a.str))); }
    function want(rule) { return all || opts.only.indexOf(rule) >= 0; }
    function hit(p, q, pad) { return p.x + pad < q.x + q.w && q.x + pad < p.x + p.w && p.y + pad < q.y + q.h && q.y + pad < p.y + p.h; }
    /* share of a screen box inside the 1920 x 1080 frame (1 when the box has no area) */
    function inFrame(bb) {
      var a = bb.w * bb.h;
      if (!(a > 0)) return 1;
      var w = Math.max(0, Math.min(F.W, bb.x + bb.w) - Math.max(0, bb.x)), h = Math.max(0, Math.min(F.H, bb.y + bb.h) - Math.max(0, bb.y));
      return w * h / a;
    }
    texts.forEach(function (t, ti) {
      var a = t.a, bb = t.bb, rb = [Math.round(bb.x), Math.round(bb.y), Math.round(bb.w), Math.round(bb.h)], offFail = false;
      if (want('smallText') && t.size < floor - 0.01) out.push({ rule: 'smallText', text: a.str, size: Math.round(t.size), floor: floor });
      if (want('offStage') && t.lit && (bb.x < safe || bb.y < safe || bb.x + bb.w > F.W - safe || bb.y + bb.h > F.H - safe)) {
        out.push(a.axis ? { rule: 'offStage', text: a.str, box: rb, axis: true } : { rule: 'offStage', text: a.str, box: rb });
        if (allow.indexOf('offStage') < 0) offFail = true;
      }
      /* cutText: a visible text (lit or faded) cut by the frame edge (1 % .. 99 % inside); fully outside is fine.
         Dimmed axis text cut while the camera leans in (z > 1.001) is skipped; lit or wide (z <= 1.001) still fails. */
      if (want('cutText') && !offFail && !t.furn && !(a.axis && !t.lit && z > 1.001)) {
        var fr = inFrame(bb);
        if (fr > 0.01 && fr < 0.99) out.push(a.axis ? { rule: 'cutText', text: a.str, inside: Math.round(fr * 100) + '%', box: rb, axis: true } : { rule: 'cutText', text: a.str, inside: Math.round(fr * 100) + '%', box: rb });
      }
      /* textSpill: a word passes the edge of the plate it sits on (F.spill). Not inside a motion (a number flying
         into a box is the design) */
      if (want('textSpill') && !opts.cross && !t.furn && plates.length) {
        var worst = F.spillAll(bb, plates);
        if (worst) out.push({ rule: 'textSpill', text: a.str, over: worst + ' px', box: rb });
      }
      var bg = a.on || Th.paper.color, cr = F.color.contrast(a.color, bg), need = a.big ? 3 : 4.5;
      if (want('lowContrast') && a.color.charAt(0) === '#' && cr < need) out.push({ rule: 'lowContrast', text: a.str, ratio: Math.round(cr * 100) / 100, need: need });
      if (want('textOverlap')) for (var j = ti + 1; j < texts.length; j++) if (hit(bb, texts[j].bb, 3) && !samePart(t, texts[j]))
        out.push(opts.cross ? { rule: 'textOverlap', text: a.str, other: texts[j].a.str, _ka: t.key, _kb: texts[j].key, _solid: Math.min(t.solid, texts[j].solid) } : { rule: 'textOverlap', text: a.str, other: texts[j].a.str });
      /* textOnLine: the ink of a line, a curve, an axis line, an arrow shaft or an arc (any stroke not drawn with
         lint: false) reaches more than 5 px into the box of a text or a formula. Faded lines and faded text count:
         they are still on screen. Text that is out of frame does not. A KaTeX box is a 1.2 em line box with empty top
         and bottom rows, so math is inset more. The stroke's half width is added, so a thick line that only touches counts. */
      /* textOnFigure: a name or a formula sits on the filled shape of a real thing (an L.figure, an L.within, the
         window of an L.lens). Text drawn inside that figure's own function is its own and may sit on it. */
      if (want('textOnFigure') && !t.furn && solids.length && inFrame(bb) >= 0.01 && bb.w > 12 && bb.h > 12) {
        var fx0 = bb.x + 6, fy0 = bb.y + 6, fx1 = bb.x + bb.w - 6, fy1 = bb.y + bb.h - 6, onFig = null;
        for (var g2 = 0; g2 < solids.length && !onFig; g2++) {
          var so = solids[g2], SP = so.P;
          if ((a.fig && a.fig === so.fig) || same(t.part, so.top)) continue;
          if (inPoly(SP, (fx0 + fx1) / 2, (fy0 + fy1) / 2)) onFig = so;
          for (var e2 = 0, e1 = SP.length - 1; e2 < SP.length && !onFig; e1 = e2++) if (segHitsBox(SP[e1][0], SP[e1][1], SP[e2][0], SP[e2][1], fx0, fy0, fx1, fy1)) onFig = so;
        }
        if (onFig) out.push(opts.cross ? { rule: 'textOnFigure', text: a.str, figure: onFig.fig, box: rb, _ka: t.key } : { rule: 'textOnFigure', text: a.str, figure: onFig.fig, box: rb });
      }
      if (!want('textOnLine') || inFrame(bb) < 0.01) return;
      var iy = a.math ? Math.max(5, t.size * 0.12) : 5;
      var inner = { x: bb.x + 5, y: bb.y + iy, w: bb.w - 10, h: bb.h - 2 * iy }, found = null, near = null;
      /* textNearLine: the same strokes, not through the text but closer to it than a quarter of its height (10 to 30 px).
         A pointer is left out: a stroke that only ends near the text and is aimed at it (an L.link, an arrow from a name). */
      var gap = Math.max(10, Math.min(30, t.size * 0.25)), my = a.math ? iy : 0;
      function strokeIn(st, x0, y0, x1, y1) {
        var P = st.P;
        if (P.length === 1) return P[0][0] > x0 && P[0][0] < x1 && P[0][1] > y0 && P[0][1] < y1;
        for (var qn = 1; qn < P.length; qn++) if (segHitsBox(P[qn - 1][0], P[qn - 1][1], P[qn][0], P[qn][1], x0, y0, x1, y1)) return true;
        return false;
      }
      function pointsAt(st, x0, y0, x1, y1) {
        var P = st.P, n = P.length, lo = -1, hi = -1, runs = 0, was = false;
        if (n < 2) return false;
        for (var qn = 1; qn < n; qn++) {
          var h = segHitsBox(P[qn - 1][0], P[qn - 1][1], P[qn][0], P[qn][1], x0, y0, x1, y1);
          if (h) { if (!was) runs++; if (lo < 0) lo = qn; hi = qn; }
          was = h;
        }
        if (runs !== 1) return false;
        function aimed(e, f) {   /* the ray from end point e, away from inner point f, meets the text box (6 px of grace) */
          var dx = e[0] - f[0], dy = e[1] - f[1], l = Math.hypot(dx, dy);
          if (!l) return false;
          var far = (x1 - x0) + (y1 - y0);
          return segHitsBox(e[0], e[1], e[0] + dx / l * far, e[1] + dy / l * far, bb.x - 6, bb.y - 6, bb.x + bb.w + 6, bb.y + bb.h + 6);
        }
        return (lo === 1 && aimed(P[0], P[Math.min(n - 1, 3)])) || (hi === n - 1 && aimed(P[n - 1], P[Math.max(0, n - 4)]));
      }
      if (inner.w > 0 && inner.h > 0) {
        for (var s2 = 0; s2 < strokes.length && !found; s2++) {
          var st2 = strokes[s2], hw = st2.hw || 0, e = gap + hw;
          if (a.ownS && st2.k >= a.ownS[0] && st2.k < a.ownS[1]) continue;   /* a kit-placed name against its own lines (an axis name, a tick number, the name of an L.dim) */
          if (same(t.part, st2.top)) continue;
          if (strokeIn(st2, inner.x - hw, inner.y - hw, inner.x + inner.w + hw, inner.y + inner.h + hw)) found = st2;
          else if (!near && strokeIn(st2, bb.x - e, bb.y + my - e, bb.x + bb.w + e, bb.y + bb.h - my + e) && !pointsAt(st2, bb.x - e, bb.y + my - e, bb.x + bb.w + e, bb.y + bb.h - my + e)) near = st2;
        }
      }
      if (found) out.push(Object.assign(found.by ? { rule: 'textOnLine', text: a.str, line: found.by, box: rb } : { rule: 'textOnLine', text: a.str, box: rb }, opts.cross ? { _ka: t.key } : {}));
      else if (near && want('textNearLine')) out.push({ rule: 'textNearLine', text: a.str, line: near.by || 'page', gap: 'under ' + Math.round(gap) + ' px', box: rb });
    });
    /* tooManyWords counts prose: the words of names and callouts. A cell of an L.table is data, as a number is: a cell
       of 1 to LIMIT.cellWords words is not counted as words, it is counted as one cell, and only a grid with more than
       LIMIT.cells lit word cells fails (a wall of text in rows). A cell that holds a sentence counts as prose. */
    var words = [], screen = [], cells = 0;
    function rawScreen(t) {
      var str = String(t.a.str || '').trim();
      if (!str) return '';
      if (t.a.math) str = str.replace(/\\pmb\{\\(\w+)\}/g, '\\$1').replace(/^\\boldsymbol\{([\s\S]*)\}$/, '$1').trim();
      return str;
    }
    texts.forEach(function (t) {
      if (t.lit && !t.furn) {
        var rs = rawScreen(t);
        if (rs) screen.push(rs);
        if (!t.a.math) {
          var tw = F.screenWords(t.a.str);
          if (t.a.cell && tw.length <= LIMIT.cellWords) { if (tw.length) cells++; }
          else words = words.concat(tw);
        }
      }
    });
    var limit = sh.card ? LIMIT.cardWords : LIMIT.words;
    if (want('tooManyWords') && words.length > limit) out.push({ rule: 'tooManyWords', words: words.length, limit: limit, list: words.join(' ') });
    else if (want('tooManyWords') && cells > LIMIT.cells) out.push({ rule: 'tooManyWords', cells: cells, limit: LIMIT.cells, of: 'word cells of a table lit' });
    var vis = rec.parts.filter(function (p) { return p.vis; }), explicit = !!st.focus;
    var top = {}, topLit = {};
    vis.forEach(function (p) { top[p.top] = true; if (explicit && p.lit && !p.tie) topLit[p.top] = true; });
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
    var hasBigLit = texts.some(function (t) { return t.lit && !t.furn && t.size >= 96 - 0.01; });
    if (!opts.only) {
      if (!sbox) out.push({ rule: 'empty', note: 'shot.draw drew nothing' });
      else {
        var bx = [Math.round(sbox.x), Math.round(sbox.y), Math.round(sbox.w), Math.round(sbox.h)];
        var dx = sbox.cx - CX, dy = sbox.cy - CY;
        /* light walk: at zoom 1, a whole stage that is centred and spans >= 48 % of the frame may light one piece at a
           time off centre or small: no offCentre / tooSmall then (the focus moves, the picture is framed) */
        var whole = rec.box ? scr(rec.box) : null, walk = explicit && whole && Math.abs(z - 1) < 1e-3 &&
          Math.abs(whole.cx - CX) <= LIMIT.dx && Math.abs(whole.cy - CY) <= LIMIT.dy && (whole.w >= LIMIT.walk * F.W || whole.h >= LIMIT.walk * F.H);
        /* taste rules are hints: they print as WARN and never block a build */
        if (!walk && (Math.abs(dx) > LIMIT.dx || Math.abs(dy) > LIMIT.dy)) warn.push({ rule: 'offCentre', centre: [Math.round(sbox.cx), Math.round(sbox.cy)], max: [LIMIT.dx, LIMIT.dy], box: bx });
        if (!walk && sbox.h < LIMIT.hFrac * F.H && sbox.w < LIMIT.wFrac * F.W && !hasBigLit) warn.push({ rule: 'tooSmall', box: bx, need: 'h >= ' + Math.round(LIMIT.hFrac * F.H) + ' or w >= ' + Math.round(LIMIT.wFrac * F.W) });
      }
      if (nTop >= 3 && vis.every(function (p) { return p.lit; })) warn.push({ rule: 'noFocus', visible: Object.keys(top), note: 'every part lit; light one' });
      /* merge repeated names (a part drawn twice) into one box per name */
      var byName = {}, names = [];
      vis.forEach(function (p) {
        if (!p.box) return;
        var tb = null;
        for (var tk = p.t0; tk < p.t1; tk++) tb = union(tb, S.texts[tk].bb);
        var e = byName[p.name];
        if (!e) { e = byName[p.name] = { name: p.name, top: p.top, box: p.box, tbox: tb, lit: p.lit, text: p.t1 > p.t0 }; names.push(e); }
        else { e.box = union(e.box, p.box); e.tbox = union(e.tbox, tb); e.lit = e.lit || p.lit; e.text = e.text || p.t1 > p.t0; }
      });
      /* edgeSliver (warning): faded parts with only 3 % .. 50 % of their box inside the frame; one warning per beat,
         one entry per top-level name (its worst part) */
      if (explicit) {
        var sl = {}, sk = [];
        names.forEach(function (e) {
          if (e.lit) return;
          var fr = inFrame(scr(e.box));
          if (fr >= 0.03 && fr <= 0.5) {
            var s0 = sl[e.top];
            if (!s0) { s0 = sl[e.top] = { f: 2, name: null }; sk.push(e.top); }
            if (fr < s0.f) { s0.f = fr; s0.name = e.name; }
          }
        });
        if (sk.length) warn.push({ rule: 'edgeSliver', parts: sk.map(function (k) { return sl[k].name + ' ' + Math.round(sl[k].f * 100) + '%'; }).join(', ') });
      }
      /* stackedParts (warning): two visible parts whose text union boxes overlap by > 60 % of the smaller box.
         Skipped: parent / child names, and a container 4x or more the other's area. */
      var wt = names.filter(function (e) { return e.tbox && e.tbox.w > 0 && e.tbox.h > 0; }), st2 = [];
      for (var pa = 0; pa < wt.length; pa++) for (var pb = pa + 1; pb < wt.length; pb++) {
        var A = wt[pa].tbox, Bx = wt[pb].tbox, aA = A.w * A.h, aB = Bx.w * Bx.h;
        if (matches(wt[pa].name, wt[pb].name) || matches(wt[pb].name, wt[pa].name)) continue;
        if (Math.max(aA, aB) >= 4 * Math.min(aA, aB)) continue;
        var ow = Math.max(0, Math.min(A.x + A.w, Bx.x + Bx.w) - Math.max(A.x, Bx.x)), oh = Math.max(0, Math.min(A.y + A.h, Bx.y + Bx.h) - Math.max(A.y, Bx.y));
        var ov = ow * oh / Math.min(aA, aB);
        if (ov > 0.6) st2.push(wt[pa].name + '+' + wt[pb].name + ' ' + Math.round(ov * 100) + '%');
      }
      if (st2.length) warn.push({ rule: 'stackedParts', parts: st2.join(', ') });
      var sw = bt.words;
      if (sw > LIMIT.say) warn.push({ rule: 'sayLength', words: sw, want: '<= ' + LIMIT.say });
      /* V4 anti-burdening frame hints (warn only, non-card beats): heavyReveal, opposingReveal, eqDump */
      var newEqSteps = 0;
      if (!sh.card) {
        var beatT = r.s.off + bt.start, newTexts = 0, newA1 = 0, newA2 = 0;
        var cA1 = String((Th.ink && Th.ink.a1) || '').toLowerCase(), cA2 = String((Th.ink && Th.ink.a2) || '').toLowerCase();
        rec.parts.forEach(function (p) {
          if (!p.vis || p.revealT == null || Math.abs(p.revealT - beatT) > 1e-6) return;
          for (var tk = p.t0; tk < p.t1; tk++) {
            if ((tk >= rec.f0 && tk < rec.f1) || ghost(tk, 0)) continue;
            var tx = S.texts[tk];
            if (!tx) continue;
            if (tx.math) {
              var ms = String(tx.str || '').match(/=/g);
              if (ms) newEqSteps += ms.length;
            }
            if (tx.cell || tx.ownS || tx.axis) continue;
            newTexts++;
          }
          if (S.fills) {
            for (var fk = p.fl0; fk < p.fl1; fk++) {
              if (ghost(fk, 6)) continue;
              var fl = S.fills[fk];
              if (!fl || fl.area < 1600) continue;
              if (fl.color === cA1) newA1++;
              else if (fl.color === cA2) newA2++;
            }
          }
        });
        if (newTexts > 5) warn.push({ rule: 'heavyReveal', count: newTexts, max: 5 });
        if (newA1 >= 2 && newA2 >= 2) warn.push({ rule: 'opposingReveal', a1: newA1, a2: newA2 });
        if (newEqSteps >= 2) warn.push({ rule: 'eqDump', steps: newEqSteps });
      }
    }
    /* cueMissing (fail): the beat names a cue that is not drawn here; cueSkipped (warn): it is, but emitted no mark
       (spot wash > 25 %, > 2 top-level parts or multiple terms, or a pale/thin/term/plain-word target). Settled frames only. */
    if (!opts.only && r.c.still && typeof bt.b.cue === 'string' && !sh.card) {
      var cnames = cueNames(S, rec), why = {}, ci = r.s.i;
      if (cnames.indexOf(bt.b.cue) < 0 && !cnames.some(function (nm) { return matches(nm, bt.b.cue); }))
        out.push({ rule: 'cueMissing', cue: bt.b.cue, fix: 'nothing by that name here; names in this shot: ' + (cnames.slice(0, 12).join(', ') || 'none (draw a c.part, or c.spot a place)') });
      else if (!r.rec.cue && !(r.rec.plate && (r.rec.plate.plated || r.rec.plate.glyphs))) {
        cueFoot(r.L, Th, r.tl, { i: ci, m: r.c.beat, target: { name: bt.b.cue } }, why);
        warn.push({ rule: 'cueSkipped', cue: bt.b.cue, note: why.area ? 'its wash would cover over ' + Math.round(CUE.area * 100) + ' % of the frame (cue a column, row, term or c.spot inside it)' : why.many ? 'names more than 2 parts or multiple terms' : 'nothing here takes a mark (pale or thin ink, a term, or plain words): leave it lit by dimming, or c.spot a box' });
      }
    }
    var issues = [], allowed = [], warns = [];
    out.forEach(function (x) { (allow.indexOf(x.rule) >= 0 ? allowed : issues).push(x); });
    warn.forEach(function (x) { (allow.indexOf(x.rule) >= 0 ? allowed : warns).push(x); });   /* plugin: allow also quiets a warning */
    return { issues: issues, allowed: allowed, warnings: warns, words: words, screen: screen, top: Object.keys(top), topLit: Object.keys(topLit),
      newEqSteps: newEqSteps || 0,
      present: texts.filter(function (t) { return !t.furn; }).map(function (t) { return t.key; }),
      box: sbox ? [Math.round(sbox.x), Math.round(sbox.y), Math.round(sbox.w), Math.round(sbox.h)] : null };
  }

  /* ------------------------------------------------------------------ public frame call */
  F.filmShot = function (filmId, which, themeId, mount, opts) {
    opts = opts || {};
    var L = film(filmId), Th = F.themes[themeId];
    if (!Th) throw new Error('Fable: no theme "' + themeId + '"');
    var tl = timeline(L, opts.durations), i = F.filmIndex(L, which == null ? 0 : which), s = tl.shots[i];
    var o = { draft: !!opts.draft, noBack: !!opts.noBack, camRest: !!opts.camRest, nowShift: +opts.nowShift || 0, noCue: !!opts.noCue };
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
      focus: r.st.focus, carry: r.c.gliding || 0, cue: r.rec.cue || null, plate: r.rec.plate || null, parts: r.rec.parts.map(function (p) { return { name: p.name, alpha: +p.alpha.toFixed(3), lit: p.lit, vis: p.vis }; }) };
    if (opts.lint === false) { res.issues = []; res.allowed = []; res.warnings = r.warnings; res.words = []; res.screen = []; return res; }
    var l = frameLint(r, Th, { only: opts.only || null, cross: !!opts.cross });
    return Object.assign(res, { issues: l.issues, allowed: l.allowed, warnings: l.warnings, words: l.words, screen: l.screen, box: l.box, top: l.top, topLit: l.topLit, present: l.present, newEqSteps: l.newEqSteps });
  };

  /* lint of beat m: every rule at its settled end, plus offStage, textOverlap and textOnFigure at the middle of the
     beat. When a `set` number is moving during the beat:
     - offStage and textOnFigure at 0.25, 0.5 and 0.75 of the beat (as in v2);
     - the collision rules (MID_RULES) at 1/6 .. 5/6 of each moving number's own motion (its set-progress). These
       samples do not depend on how long the voice is, so a crossing is found before `fable voice` exactly as after it
       (backlog 14). What counts there:
         textOverlap   two different parts' texts on each other while both are printed solid (opacity >= LIMIT.solid,
                       focus dimming aside). Not a part's own texts, not a clone on its source (same string, same
                       top-level part), not a text that fades in or out over another (a cross-fade), not texts that
                       are both gone when the beat settles (terms that collapse into their sum).
         textOnLine, textOnFigure   between different top-level parts, the text still on screen when the beat settles,
                       and on the line at 2 or more of the 5 samples of one motion (it rides the line; at one sample
                       it only passes through, as a row does when it enters a bin's frame). Counted per text (its
                       part and index), by distinct sample: two texts with the same word that each cross once do not
                       add up to a ride.
       offStage and cutText are not tested there (a thing may enter from off the stage), nor textNearLine (a row
       brushing past a slot or a frame).
     Mid-beat samples put the camera where this beat puts it (a camera move in transit is not reported).
     manyDrivers (a hint): the beat sets > 3 numbers. */
  var MID_RULES = ['textOverlap', 'textOnLine', 'textOnFigure'];
  F.filmMidRules = MID_RULES;
  F.filmBeatLint = function (filmId, which, m, themeId, opts) {
    opts = opts || {};
    var L = film(filmId), tl = timeline(L, opts.durations), i = F.filmIndex(L, which), s = tl.shots[i], bt = s.beats[m];
    var a = F.filmShot(filmId, i, themeId, null, { beat: m, durations: opts.durations });
    var one = s.beats.length === 1, t0 = one ? 0 : bt.start, td = one ? s.dur : bt.dur, r0 = s.off + bt.start, r1 = r0 + bt.dur;
    var active = tl.runs[s.run].ev.filter(function (e) {
      if (e.kind !== 'set' || e.i > i || (e.i === i && e.m > m)) return false;
      var e0 = e.t + (e.after || 0);
      return e0 < r1 - 1e-9 && e0 + (e.as === 'step' ? 0 : e.over) > r0 + 1e-9;
    }), moving = active.length > 0;
    /* sample moments (seconds in the shot). Still beat: the middle, as in v2. A beat with a moving number: offStage and
       textOnFigure at 0.25, 0.5 and 0.75 of the beat (as in v2), and the collision rules at 1/6 .. 5/6 of each moving
       number's own motion. Those do not depend on the voice: what `fable check` finds before `fable voice` it finds
       after it, and nothing more (text on text is tested nowhere else in a moving beat). */
    var OLD = ['offStage', 'textOverlap', 'textOnFigure'], samples = [{ t: t0 + 0.5 * td, at: true, only: moving ? ['offStage', 'textOnFigure'] : OLD }];   /* at: true prints "(mid-beat)" as in v2 */
    if (moving) {
      var lo = one ? 0 : bt.start, hi = one ? s.dur : bt.start + bt.dur, mids = [];
      [0.25, 0.75].forEach(function (f) { samples.push({ t: t0 + f * td, at: 'beat ' + f * 100 + '%', only: ['offStage', 'textOnFigure'], camRest: true }); });
      active.forEach(function (e) {
        if (e.as === 'step') return;
        var e0 = e.t + (e.after || 0) - s.off;
        [1, 2, 3, 4, 5].forEach(function (k6) {
          var t = e0 + k6 / 6 * e.over;
          if (!(t > lo + 1e-6 && t < hi - 1e-6)) return;
          for (var q = 0; q < mids.length; q++) if (Math.abs(mids[q].t - t) < 1 / 30) return;
          mids.push({ t: t, at: 'set ' + e.key + ' ' + Math.round(k6 / 6 * 100) + '%', only: MID_RULES, cross: true, camRest: true, key: e.key });
        });
      });
      if (mids.length > 15) { mids.sort(function (x, y) { return x.t - y.t; }); var stepN = mids.length / 15; mids = mids.filter(function (x, q) { return Math.floor(q / stepN) !== Math.floor((q - 1) / stepN) || q === 0; }).slice(0, 15); }
      samples = samples.concat(mids);
    }
    var seen = {};
    function sig(x) { return x.rule + '|' + (x.text || '') + '|' + (x.other || ''); }
    a.issues.concat(a.allowed).forEach(function (x) { seen[sig(x)] = true; });
    var stays = {}, ride = {};
    (a.present || []).forEach(function (k) { stays[k] = true; });
    var issues = a.issues.slice(), allowed = a.allowed.slice(), warnings = a.warnings.slice(), allow = (L.allow || []).concat(a.shot.allow || [], bt.b.allow || []);
    samples.forEach(function (sm, si) {
      var b = F.filmShot(filmId, i, themeId, null, { t: sm.t, durations: opts.durations, only: sm.only, cross: !!sm.cross, camRest: !!sm.camRest, noCue: true });
      b.issues.concat(b.allowed).forEach(function (x) {
        if (sm.cross) {
          /* text on text counts while both are printed solid: a text that fades in or out over another is a
             cross-fade (the design), and so are texts that are all gone when the beat settles (terms that collapse into
             their sum). A solid text sitting on a text that stays is a smear, even if it is gone at the end.
             text on a line or a figure: only when the text is still on screen when the beat settles, and only when it
             is there at 2 or more of the 5 samples of one motion (it rides the line). At one sample it passes through
             (a row that enters a bin crosses the bin's frame), which is motion, not a smear. */
          var goneA = x._ka != null && !stays[x._ka], goneB = x._kb != null && !stays[x._kb];
          if (x.rule === 'textOverlap') { if ((goneA && goneB) || !(x._solid >= LIMIT.solid)) return; }
          else if (goneA || goneB) return;
          var inst = x._ka;
          x = Object.assign({}, x); delete x._ka; delete x._kb; delete x._solid;
          if (x.rule !== 'textOverlap') {
            /* "rides" = ONE text (its own key: part + index, not its printed string) on the same line or figure at 2 or
               more DIFFERENT samples of one motion. Two texts that print the same word (a YES in two rows) and cross
               the line once each, at the same sample, are two passes, not one ride. */
            var rk = sm.key + '|' + x.rule + '|' + (inst == null ? 'text:' + (x.text || '') : inst) + '|' + (x.line || x.figure || '');
            var at = ride[rk] || (ride[rk] = []);
            if (at.indexOf(si) < 0) at.push(si);
            if (at.length < 2) return;
          }
        }
        if (seen[sig(x)]) return;
        seen[sig(x)] = true;
        (allow.indexOf(x.rule) >= 0 ? allowed : issues).push(Object.assign({ mid: sm.at }, x));
      });
    });
    /* saidNotShown (a hint): the voice names an action (K.says) and the picture is the same early, half way and late
       in the beat: nothing is revealed, nothing moves, no medium runs. The walk of the light and the camera do not count. */
    var acts = !a.shot.card && F.kit && F.kit.says ? F.kit.says(bt.say) : [];
    if (acts.length && !(bt.b.show || []).length && !(bt.b.hide || []).length && !bt.b.set.length && !moving) {
      var mark = function (f) {
        var g = F.filmShot(filmId, i, themeId, null, { t: t0 + f * td, durations: opts.durations, lint: false, noCue: true }).S.svg.querySelector('g.shot');
        if (g) { g = g.cloneNode(true); Array.prototype.forEach.call(g.querySelectorAll('g.cue'), function (n) { n.parentNode.removeChild(n); }); }   /* the cue moves; it shows nothing new */
        return g ? g.innerHTML.replace(/ opacity="[^"]*"/g, '').replace(/url\(#[^)]*\)/g, '').replace(/ id="[^"]*"/g, '') : '';
      };
      var m0 = mark(0.31);              /* three uneven moments: a medium that loops cannot look the same at all of them */
      if (m0 === mark(0.57) && m0 === mark(0.89)) (allow.indexOf('saidNotShown') >= 0 ? allowed : warnings).push({ rule: 'saidNotShown', says: acts.join(', ') });
    }
    if (bt.b.set.length > 3) (allow.indexOf('manyDrivers') >= 0 ? allowed : warnings).push({ rule: 'manyDrivers', sets: bt.b.set.length, names: bt.b.set.map(function (x) { return x.key; }).join(',') });
    return { i: i, id: a.shot.id, n: a.n, m: m, nb: s.beats.length, key: bt.key, say: bt.say, dur: s.dur, beatDur: bt.dur, run: s.run, scene: s.scene,
      issues: issues, allowed: allowed, warnings: warnings, words: a.words, screen: a.screen, box: a.box, top: a.top, topLit: a.topLit, camZ: a.camZ, focus: a.focus, moving: moving, newEqSteps: a.newEqSteps || 0 };
  };
  /* every beat of a shot, merged (issues carry their beat number b, 1-based) */
  F.filmLint = function (filmId, which, themeId, opts) {
    var L = film(filmId), tl = timeline(L, (opts || {}).durations), i = F.filmIndex(L, which), s = tl.shots[i];
    var out = { i: i, id: L.shots[i].id, n: L.shots.length, dur: s.dur, issues: [], allowed: [], warnings: [], words: [], screen: [], box: null, beats: [] };
    s.beats.forEach(function (bt) {
      var l = F.filmBeatLint(filmId, i, bt.m, themeId, opts), tag = function (x) { return Object.assign({ b: bt.m + 1 }, x); };
      out.issues = out.issues.concat(l.issues.map(tag)); out.allowed = out.allowed.concat(l.allowed.map(tag));
      out.warnings = out.warnings.concat(l.warnings.map(tag)); out.words = l.words; out.screen = l.screen; out.box = l.box; out.beats.push(l);
    });
    return out;
  };
})();
