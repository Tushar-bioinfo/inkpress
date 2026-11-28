(function (global) {
  'use strict';

  // Ink.video: General Riso Video Storyboard Runtime (Branch 1 Phase 1B, Wave 2-A).
  // Compiles episode.json + assets + cues.json (or 124 WPM draft timing) into a standard Ink.scene
  // with strict 6-layer z-order, first-class solo/retire/replace/dockChip transitions, clause-synced
  // V5 focusMark attention, unified optical-centered safe-clamped camera, holds/keyframes metadata,
  // and Ink.video.createClassAdapter for synced L3+ InkClassShell interactive playback.
  // Preserves Ink.stage untouched. Deterministic PRNG-free & token-only colors.
  const Ink = (global.Ink = global.Ink || {});
  const clamp = Ink.clamp || ((v, lo, hi) => (v < lo ? lo : v > hi ? hi : v));
  const mix = Ink.mix || ((a, b, t) => a + (b - a) * t);

  const STAGE_W = 1920;
  const STAGE_H = 1080;
  const PLATE = Object.freeze({ x0: 56, y0: 56, x1: 1864, y1: 1024 });
  const SAFE = Object.freeze({ x0: 68, y0: 68, x1: 1852, y1: 1012 });
  const SAFE_AREA = (SAFE.x1 - SAFE.x0) * (SAFE.y1 - SAFE.y0);

  const DEFAULT_DRAFT_WPM = 124;
  const PAUSE_MIN_SEC = 0.1;
  const PAUSE_MAX_SEC = 8.0;
  const PAUSE_DEFAULT_SEC = 0.7;
  const PAUSE_BREATH_SEC = 1.7;
  const POINT_PAUSE_SEC = 1.3;
  const PAUSE_TAG_SOURCE = '\\[\\s*pause(?:\\s+(?:(breath|short|point)|([+-]?(?:\\d+\\.?\\d*|\\.\\d+))\\s*(?:secs?|s)?))?\\s*\\]';
  const SHOT_VERBS = Object.freeze(['center', 'lean', 'walk', 'back', 'cut']);
  const NOOP_ZOOM_MIN_SCALE = (Ink.cue && Ink.cue.NOOP_ZOOM_MIN_SCALE != null) ? Ink.cue.NOOP_ZOOM_MIN_SCALE : 1.08;
  const Q_ENTER_SEC = 0.6;
  const Q_EXIT_SEC = 0.5;
  const Q_HOLD_MIN_SEC = 3.5;

  const DEFAULTS = Object.freeze({
    leadSec: 0.6,
    holdSec: 2.4,
    resultHoldSec: 3.2,
    predictHoldSec: 4.5,
    computeHoldSec: 6.5,
    attentionLeadSec: 0.12,
    glowRampSec: 0.4,
    dimRampSec: 0.6,
    releaseRampSec: 0.8,
    retireDurSec: 0.6,
    retireDriftPx: 40,
    breathSec: 0.3,
    enterDurSec: 0.9,
    revealDurSec: 0.4,
    cameraDurSec: 1.3,
    macroDurSec: 2.4,
    ponderDim: 0.30,
    pointPauseSec: POINT_PAUSE_SEC,
  });

  function isPlainObj(v) {
    return Boolean(v && typeof v === 'object' && !Array.isArray(v));
  }

  function toList(val) {
    if (val == null || val === false || val === '') return [];
    if (Array.isArray(val)) return val.filter((x) => x != null && x !== false && x !== '').map(String);
    return [String(val)];
  }

  function dedupList(items) {
    const out = [];
    const seen = new Set();
    for (const item of toList(items)) {
      if (!seen.has(item)) {
        seen.add(item);
        out.push(item);
      }
    }
    return out;
  }

  function extractPartIds(val) {
    const out = [];
    const seen = new Set();
    for (const item of toList(val)) {
      const parsed = parseFocusTarget(item);
      if (parsed.partId && !seen.has(parsed.partId)) {
        seen.add(parsed.partId);
        out.push(parsed.partId);
      }
    }
    return out;
  }

  function roundSec(v) {
    return Number(Number(v || 0).toFixed(4));
  }

  function parseFiniteNumber(val) {
    if (val === null || val === undefined || typeof val === 'boolean') return null;
    if (typeof val === 'string' && !val.trim()) return null;
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
  }

  function parsePositiveFinite(val) {
    const n = parseFiniteNumber(val);
    return (n != null && n > 0) ? n : null;
  }

  function resolvePointPauseSec(val) {
    const n = parsePositiveFinite(val);
    if (n == null) return POINT_PAUSE_SEC;
    return roundSec(clamp(n, PAUSE_MIN_SEC, PAUSE_MAX_SEC));
  }

  function resolveEpisodePointPauseSec(episodeSpec, opts) {
    const candidates = [
      opts && opts.pointPauseSec,
      episodeSpec && episodeSpec.pointPauseSec,
      episodeSpec && episodeSpec.audio && episodeSpec.audio.pointPauseSec,
    ];
    for (const cand of candidates) {
      const n = parsePositiveFinite(cand);
      if (n != null) return roundSec(clamp(n, PAUSE_MIN_SEC, PAUSE_MAX_SEC));
    }
    return POINT_PAUSE_SEC;
  }

  function resolveSubCuePauseSec(pauseVal, pointPauseSec) {
    if (pauseVal == null || pauseVal === false) return null;
    if (pauseVal === true || (typeof pauseVal === 'string' && pauseVal.trim().toLowerCase() === 'point')) {
      return resolvePointPauseSec(pointPauseSec);
    }
    const n = parsePositiveFinite(pauseVal);
    if (n == null) return null;
    return roundSec(clamp(n, PAUSE_MIN_SEC, PAUSE_MAX_SEC));
  }

  function resolveZoomScale(box, opts) {
    if (Ink.cue && typeof Ink.cue.resolveZoomScale === 'function') {
      return Ink.cue.resolveZoomScale(box, opts);
    }
    const o = opts || {};
    const tBox = toRectBox(box);
    const valid = Boolean(tBox && tBox.w > 0 && tBox.h > 0);
    const minNum = parsePositiveFinite(o.minScale);
    const minScale = minNum != null ? minNum : NOOP_ZOOM_MIN_SCALE;
    const cam = (Ink.cue && typeof Ink.cue.cameraForBox === 'function')
      ? Ink.cue.cameraForBox(box, o)
      : { x: 0, y: 0, scale: 1, cx: STAGE_W * 0.5, cy: STAGE_H * 0.5, sMaxFit: 1, active: false };
    return {
      valid,
      scale: cam.scale,
      sMaxFit: cam.sMaxFit,
      minScale,
      isNoop: !valid || !Number.isFinite(cam.scale) || cam.scale < minScale,
      cam,
    };
  }

  function checkNoopZoom(box, opts) {
    if (Ink.cue && typeof Ink.cue.checkNoopZoom === 'function') {
      return Ink.cue.checkNoopZoom(box, opts);
    }
    const r = resolveZoomScale(box, opts);
    return Object.assign({ ok: !r.isNoop }, r);
  }

  function easeIo(p) {
    const easings = Ink.cue && Ink.cue.EASINGS;
    if (easings && typeof easings.io === 'function') return easings.io(p);
    const t = clamp(p, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function easeOut(p) {
    const easings = Ink.cue && Ink.cue.EASINGS;
    if (easings && typeof easings.out === 'function') return easings.out(p);
    const t = clamp(p, 0, 1);
    return 1 - Math.pow(1 - t, 3);
  }

  function applyEase(p, ease) {
    const u = clamp(Number(p) || 0, 0, 1);
    if (typeof ease === 'function') return ease(u);
    const key = String(ease || 'io');
    const motionE = Ink.motion && Ink.motion.E;
    if (motionE && typeof motionE[key] === 'function') return motionE[key](u);
    if (key === 'lin' || key === 'linear') return u;
    if (key === 'out') return easeOut(u);
    if (key === 'in') return u * u * u;
    if (key === 'back') {
      const c = 1.7;
      return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2);
    }
    if (key === 'spring') {
      if (Ink.motion && typeof Ink.motion.spring === 'function') return Ink.motion.spring(u);
      if (u <= 0) return 0;
      if (u >= 1) return 1;
      const g = (x) => 1 - Math.exp(-6 * x) * Math.cos(Math.PI * 2 * 1.25 * x);
      return g(u) + u * (1 - g(1));
    }
    return easeIo(u);
  }

  function mapSub(val, a, b, ease) {
    const lo = Number(a) || 0;
    const hi = b != null ? Number(b) : 1;
    if (!(hi > lo)) return applyEase(val >= hi ? 1 : 0, ease);
    return applyEase(clamp((val - lo) / (hi - lo), 0, 1), ease);
  }

  function focusDimFor(dark) {
    if (Ink.cue && typeof Ink.cue.focusDimFor === 'function') return Ink.cue.focusDimFor(dark);
    return dark ? 0.42 : ((Ink.riso && Ink.riso.ROSE_FOCUS && Ink.riso.ROSE_FOCUS.dim != null) ? Ink.riso.ROSE_FOCUS.dim : 0.35);
  }
  function focusFadeSec() {
    return (Ink.riso && Ink.riso.ROSE_FOCUS && Ink.riso.ROSE_FOCUS.fadeSec > 0) ? Ink.riso.ROSE_FOCUS.fadeSec : 2.1;
  }
  function smoothstep01(p) {
    const x = clamp(p, 0, 1);
    return x * x * (3 - 2 * x);
  }
  function smootherstep01(p) {
    const x = clamp(p, 0, 1);
    return x * x * x * (x * (6 * x - 15) + 10);
  }
  function focusTiming() {
    const rf = Ink.riso && Ink.riso.ROSE_FOCUS ? Ink.riso.ROSE_FOCUS : null;
    const inSec = (rf && rf.inSec > 0) ? Number(rf.inSec) : 1.8;
    const outSec = (rf && rf.outSec > 0) ? Number(rf.outSec) : 2.4;
    const handoffSec = (rf && rf.handoffSec > 0) ? Number(rf.handoffSec) : 1.4;
    const dimInSec = (rf && rf.fadeSec > 0) ? Number(rf.fadeSec) : 2.1;
    return { inSec, outSec, handoffSec, dimInSec };
  }

  // ---------- Pause Parsing & 124 WPM Draft Timing ----------
  function makePauseRe() {
    return new RegExp(PAUSE_TAG_SOURCE, 'gi');
  }

  function parsePauseSegments(text, opts) {
    const src = String(text == null ? '' : text);
    if (!src.trim()) return [];
    const pointSec = resolvePointPauseSec(opts && opts.pointPauseSec);
    const re = makePauseRe();
    const segs = [];
    let last = 0;
    let m;
    while ((m = re.exec(src)) !== null) {
      const speech = src.slice(last, m.index).replace(/\s+/g, ' ').trim();
      if (speech) segs.push({ kind: 'speech', text: speech });
      let rawSec;
      let isPoint = false;
      if (m[1]) {
        const kw = m[1].toLowerCase();
        if (kw === 'breath') {
          rawSec = PAUSE_BREATH_SEC;
        } else if (kw === 'point') {
          rawSec = pointSec;
          isPoint = true;
        } else {
          rawSec = PAUSE_DEFAULT_SEC;
        }
      } else if (m[2] !== undefined) {
        rawSec = Number(m[2]);
      } else {
        rawSec = PAUSE_DEFAULT_SEC;
      }
      if (Number.isFinite(rawSec)) {
        const sec = roundSec(clamp(rawSec, PAUSE_MIN_SEC, PAUSE_MAX_SEC));
        segs.push(isPoint ? { kind: 'pause', pauseKind: 'point', sec } : { kind: 'pause', sec });
      }
      last = m.index + m[0].length;
    }
    const tail = src.slice(last).replace(/\s+/g, ' ').trim();
    if (tail) segs.push({ kind: 'speech', text: tail });
    return segs;
  }

  function stripPauseTags(text) {
    return String(text == null ? '' : text)
      .replace(makePauseRe(), ' ')
      .replace(/\s+([,.;:!?])/g, '$1')
      .replace(/[ \t\r\n]+/g, ' ')
      .trim();
  }

  function countWords(text) {
    const clean = stripPauseTags(text);
    if (!clean) return 0;
    return clean.split(/[\s\u2014\u2013]+/).filter((tok) => /[A-Za-z0-9]/.test(tok)).length;
  }

  function resolveBeatStop(beat) {
    if (!beat) return null;
    const rawStop = typeof beat.stop === 'string' ? beat.stop.trim().toLowerCase() : '';
    const hasStopFlag = Boolean(rawStop || isPlainObj(beat.stop) || beat.stop === true);
    const hasStop = Boolean(beat.think || beat.predict || beat.compute || hasStopFlag);
    if (!hasStop) return null;
    const isCompute = Boolean(beat.compute || rawStop === 'compute');
    const kind = isCompute ? 'compute' : ((beat.predict || rawStop === 'predict') ? 'predict' : 'think');
    const cfg = isPlainObj(beat.think)
      ? beat.think
      : (isPlainObj(beat.predict)
        ? beat.predict
        : (isPlainObj(beat.compute)
          ? beat.compute
          : (isPlainObj(beat.stop) ? beat.stop : {})));
    const strPrompt = [cfg.prompt, cfg.q, typeof beat.think === 'string' ? beat.think : '', typeof beat.predict === 'string' ? beat.predict : '', typeof beat.compute === 'string' ? beat.compute : '']
      .map((s) => (typeof s === 'string' ? s.trim() : ''))
      .find(Boolean);
    return {
      kind,
      isCompute,
      prompt: strPrompt || (isCompute ? 'Compute the answer.' : 'Predict what happens next.'),
      target: cfg.target || null,
      box: cfg.box || null,
      dim: cfg.dim != null ? Number(cfg.dim) : DEFAULTS.ponderDim,
      badgeC: cfg.badgeC || 'c3',
    };
  }

  function resolveBeatPostHoldSec(beat) {
    const h = beat && beat.holds;
    const stop = resolveBeatStop(beat);
    const floor = stop ? Q_HOLD_MIN_SEC : 0;
    if (h && Number.isFinite(Number(h.postSec))) return Math.max(floor, Number(h.postSec));
    if (beat && Number.isFinite(Number(beat.audioHold))) return Math.max(floor, Number(beat.audioHold));
    if (beat && Number.isFinite(Number(beat.holdSec))) return Math.max(floor, Number(beat.holdSec));
    if (stop && stop.isCompute) return Math.max(Q_HOLD_MIN_SEC, DEFAULTS.computeHoldSec);
    if (stop) return Math.max(Q_HOLD_MIN_SEC, DEFAULTS.predictHoldSec);
    if (beat && beat.result) return DEFAULTS.resultHoldSec;
    return DEFAULTS.holdSec;
  }

  function draftBeatTiming(beat, opts) {
    const o = opts || {};
    const wpm = Math.max(60, Number(o.draftWpm || DEFAULT_DRAFT_WPM));
    const pointPauseSec = resolvePointPauseSec(o.pointPauseSec);
    const narration = String((beat && (beat.narration != null ? beat.narration : beat.say)) || '');
    const segs = parsePauseSegments(narration, { pointPauseSec });
    const hasSpeech = segs.some((s) => s.kind === 'speech');
    const hasAnySeg = segs.length > 0;
    const explicitLead = beat && beat.holds && beat.holds.leadSec != null ? Number(beat.holds.leadSec) : null;
    const leadSec = explicitLead != null && Number.isFinite(explicitLead)
      ? Math.max(0, explicitLead)
      : (hasAnySeg ? DEFAULTS.leadSec : 0);
    let trailingPauseSec = 0;
    if (hasSpeech) {
      for (let i = segs.length - 1; i >= 0; i--) {
        if (segs[i].kind !== 'pause') break;
        trailingPauseSec += Number(segs[i].sec) || 0;
      }
      trailingPauseSec = roundSec(trailingPauseSec);
    }
    const rawHoldSec = resolveBeatPostHoldSec(beat);
    const isStop = Boolean(resolveBeatStop(beat));
    const holdSec = isStop
      ? roundSec(rawHoldSec)
      : roundSec(Math.max(0, rawHoldSec - trailingPauseSec));

    let cursor = 0;
    const clauses = [];
    const pauses = [];
    let ci = 0;
    let pi = 0;

    for (const seg of segs) {
      if (seg.kind === 'speech') {
        const w = Math.max(1, countWords(seg.text));
        const dur = roundSec(Math.max(0.35, (w * 60) / wpm));
        clauses.push({
          index: ci++,
          text: seg.text,
          beatStartSec: roundSec(cursor),
          beatEndSec: roundSec(cursor + dur),
        });
        cursor += dur;
      } else if (seg.kind === 'pause') {
        const dur = roundSec(seg.sec);
        const pEntry = {
          index: pi++,
          sec: dur,
          beatStartSec: roundSec(cursor),
          beatEndSec: roundSec(cursor + dur),
        };
        if (seg.pauseKind === 'point') pEntry.kind = 'point';
        pauses.push(pEntry);
        cursor += dur;
      }
    }

    const clipDurSec = roundSec(cursor);
    const explicitDur = beat && (beat.durSec != null ? Number(beat.durSec) : (beat.dur != null ? Number(beat.dur) : NaN));
    const minDur = roundSec((hasSpeech || clipDurSec > 0) ? (leadSec + clipDurSec + holdSec) : Math.max(2.0, holdSec));
    const durSec = roundSec(Number.isFinite(explicitDur) && explicitDur > minDur ? explicitDur : minDur);

    return {
      isDraft: true,
      leadSec: roundSec(leadSec),
      holdSec: roundSec(holdSec),
      clipDurSec,
      durSec,
      clauses,
      pauses,
    };
  }

  // ---------- numbers.json Interpolation ({key.path}) ----------
  function resolvePath(root, dotPath) {
    if (!root || !dotPath) return undefined;
    const parts = String(dotPath).split('.');
    let cur = root;
    for (const k of parts) {
      if (cur == null || typeof cur !== 'object') return undefined;
      cur = cur[k];
    }
    return cur;
  }

  function formatInterpVal(v) {
    if (v == null) return '';
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) return String(v);
      return Number.isInteger(v) ? String(v) : String(Number(v.toFixed(6)));
    }
    return String(v);
  }

  function interpolateString(str, numbers) {
    if (typeof str !== 'string' || !numbers || str.indexOf('{') === -1) return str;
    let out = str.replace(/\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g, (full, pathKey, offset, whole) => {
      const val = resolvePath(numbers, pathKey);
      if (val === undefined) return full;
      const formatted = formatInterpVal(val);
      const before = whole.slice(0, offset);
      if (/\\(?:focus\s*\{[^}]*\}|lv|frac|dfrac|tfrac|sqrt|text|mathrm|mathbf|ca|cb|cc|cd|mu)\s*$/.test(before)) {
        return `{${formatted}}`;
      }
      return formatted;
    });
    out = out.replace(/\{([A-Za-z_][A-Za-z0-9_.-]*)\}/g, (full, pathKey, offset, whole) => {
      const before = whole.slice(0, offset);
      // Protect LaTeX commands like \bar{x}, \sqrt{n}, \dfrac{s}, \mu{...}, \mathrm{SE}, \focus{key}{expr}
      if (/\\[A-Za-z]+\s*$/.test(before)) return full;
      const val = resolvePath(numbers, pathKey);
      return val === undefined ? full : formatInterpVal(val);
    });
    return out;
  }

  function interpolateValue(val, numbers) {
    if (!numbers) return val;
    if (typeof val === 'string') return interpolateString(val, numbers);
    if (Array.isArray(val)) return val.map((item) => interpolateValue(item, numbers));
    if (isPlainObj(val)) {
      const out = {};
      for (const [k, v] of Object.entries(val)) {
        out[k] = interpolateValue(v, numbers);
      }
      return out;
    }
    return val;
  }

  // ---------- Cue Data Lookup & Time Resolution ----------
  function lookupBeatCue(cuesData, beatId) {
    if (!cuesData || !beatId) return null;
    if (cuesData.beats && cuesData.beats[beatId]) return cuesData.beats[beatId];
    if (Array.isArray(cuesData.beatList)) {
      return cuesData.beatList.find((b) => b && b.beatId === beatId) || null;
    }
    if (Array.isArray(cuesData.beats)) {
      return cuesData.beats.find((b) => b && b.beatId === beatId) || null;
    }
    return null;
  }

  function resolveSubCueTime(atSpec, beatTiming, leadAdvanceDefault) {
    const bStart = beatTiming.start;
    const bEnd = beatTiming.end;
    const vStart = beatTiming.voiceStart;
    const vEnd = beatTiming.voiceEnd;
    const adv = leadAdvanceDefault != null ? Number(leadAdvanceDefault) : DEFAULTS.attentionLeadSec;

    if (atSpec == null || atSpec === 'start' || atSpec === 'beatStart' || atSpec === 'enter') return bStart;
    if (typeof atSpec === 'number' && Number.isFinite(atSpec)) return clamp(bStart + atSpec, bStart, bEnd);

    const raw = String(atSpec).trim();
    if (!raw) return bStart;
    if (raw === 'end' || raw === 'settled' || raw === 'beatEnd') return Math.max(bStart, bEnd - 0.05);
    if (raw === 'post' || raw === 'hold' || raw === 'voiceEnd') return vEnd;
    if (raw === 'voiceStart') return vStart;

    const mClause = /^clause:(\d+)(?::(start|mid|end))?(?:\s*([+-]\s*[\d.]+))?$/i.exec(raw);
    if (mClause) {
      const idx = Number(mClause[1]);
      const part = (mClause[2] || 'start').toLowerCase();
      const offset = mClause[3] ? Number(mClause[3].replace(/\s+/g, '')) : 0;
      const cl = beatTiming.clauses[idx];
      if (cl) {
        let base;
        if (part === 'end') base = cl.end;
        else if (part === 'mid') base = (cl.start + cl.end) * 0.5;
        else base = cl.start - adv;
        return roundSec(clamp(base + offset, bStart, bEnd));
      }
      // Fallback if clause index exceeds parsed clauses: evenly distribute across speech window
      const span = Math.max(0.4, vEnd - vStart);
      const est = vStart + (idx / Math.max(1, beatTiming.clauses.length + 1)) * span - adv + offset;
      return roundSec(clamp(est, bStart, bEnd));
    }

    const mPause = /^pause:(\d+)(?::(start|mid|end))?(?:\s*([+-]\s*[\d.]+))?$/i.exec(raw);
    if (mPause) {
      const idx = Number(mPause[1]);
      const part = (mPause[2] || 'start').toLowerCase();
      const offset = mPause[3] ? Number(mPause[3].replace(/\s+/g, '')) : 0;
      const p = beatTiming.pauses[idx];
      if (p) {
        const base = part === 'end' ? p.end : part === 'mid' ? (p.start + p.end) * 0.5 : p.start;
        return roundSec(clamp(base + offset, bStart, bEnd));
      }
      return roundSec(clamp(vEnd + offset, bStart, bEnd));
    }

    const num = Number(raw);
    if (Number.isFinite(num)) return roundSec(clamp(bStart + num, bStart, bEnd));
    return bStart;
  }

  // ---------- Normalize Episode & Compile Pure Timeline ----------
  function extractScenes(episodeSpec) {
    if (Array.isArray(episodeSpec && episodeSpec.scenes) && episodeSpec.scenes.length) {
      return episodeSpec.scenes.slice();
    }
    if (Array.isArray(episodeSpec && episodeSpec.beats)) {
      return [{ id: episodeSpec.id || 's01', beats: episodeSpec.beats, initialParts: episodeSpec.initialParts, layout: episodeSpec.layout }];
    }
    return [];
  }

  function toRectBox(box) {
    if (!box) return null;
    if (Ink.cue && typeof Ink.cue.boxOfAnchor === 'function') {
      return Ink.cue.boxOfAnchor(box);
    }
    if (Array.isArray(box)) {
      if (box.length < 4) return null;
      const x = Number(box[0]);
      const y = Number(box[1]);
      const w = Number(box[2]);
      const h = Number(box[3]);
      return (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(w) && Number.isFinite(h))
        ? { x, y, w, h }
        : null;
    }
    if (box.box && box.box !== box) return toRectBox(box.box);
    if (box.w != null && box.h != null && box.x != null && box.y != null) {
      const x = Number(box.x);
      const y = Number(box.y);
      const w = Number(box.w);
      const h = Number(box.h);
      return (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(w) && Number.isFinite(h))
        ? { x, y, w, h }
        : null;
    }
    if (box.cx != null && box.cy != null) {
      const cx = Number(box.cx);
      const cy = Number(box.cy);
      const r = box.r != null ? Number(box.r) : 16;
      return (Number.isFinite(cx) && Number.isFinite(cy) && Number.isFinite(r))
        ? { x: cx - r, y: cy - r, w: r * 2, h: r * 2 }
        : null;
    }
    return null;
  }

  function centerOffsetForBox(box) {
    const b = toRectBox(box);
    if (!b || !(b.w > 0 && b.h > 0)) return [0, 0];
    return [
      roundSec(STAGE_W * 0.5 - (b.x + b.w * 0.5)),
      roundSec(STAGE_H * 0.5 - (b.y + b.h * 0.5)),
    ];
  }

  function nearestPlateEdgeVector(box) {
    const b = toRectBox(box);
    if (!b || !(b.w > 0 && b.h > 0)) return [-1, 0];
    const dLeft = Math.max(0, b.x - PLATE.x0);
    const dRight = Math.max(0, PLATE.x1 - (b.x + b.w));
    const dTop = Math.max(0, b.y - PLATE.y0);
    const dBottom = Math.max(0, PLATE.y1 - (b.y + b.h));
    const m = Math.min(dLeft, dRight, dTop, dBottom);
    if (m === dLeft) return [-1, 0];
    if (m === dRight) return [1, 0];
    if (m === dTop) return [0, -1];
    return [0, 1];
  }

  function defaultDockBox(corner, custom) {
    const c = custom || {};
    const w = Math.min(480, Math.max(180, Number(c.w) || 360));
    const h = Math.min(240, Math.max(72, Number(c.h) || 112));
    const tag = String(corner || c.corner || 'tr').toLowerCase();
    // Enforce <= 12% safe area invariant on default corner memory chip
    const areaFrac = (w * h) / SAFE_AREA;
    const scaleDown = areaFrac > 0.12 ? Math.sqrt(0.115 / areaFrac) : 1;
    const dw = Math.round(w * scaleDown);
    const dh = Math.round(h * scaleDown);
    if (tag === 'tl') return { x: SAFE.x0 + 16, y: SAFE.y0 + 16, w: dw, h: dh };
    if (tag === 'bl') return { x: SAFE.x0 + 16, y: SAFE.y1 - 16 - dh, w: dw, h: dh };
    if (tag === 'br') return { x: SAFE.x1 - 16 - dw, y: SAFE.y1 - 16 - dh, w: dw, h: dh };
    return { x: SAFE.x1 - 16 - dw, y: SAFE.y0 + 16, w: dw, h: dh };
  }

  function boxUnion(boxes) {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const b of boxes) {
      if (!b || !(b.w > 0 && b.h > 0)) continue;
      if (b.x < x0) x0 = b.x;
      if (b.y < y0) y0 = b.y;
      if (b.x + b.w > x1) x1 = b.x + b.w;
      if (b.y + b.h > y1) y1 = b.y + b.h;
    }
    return Number.isFinite(x0) && x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
  }

  function compileTimeline(episodeSpec, cuesData, opts) {
    const o = opts || {};
    const pointPauseSec = resolveEpisodePointPauseSec(episodeSpec, o);
    const scenes = extractScenes(episodeSpec);
    const beats = [];
    const beatsById = {};
    const holds = [];
    const keyframes = [];
    const sceneRanges = [];

    let cursorSec = 0;
    let isDraft = !cuesData;

    for (let si = 0; si < scenes.length; si++) {
      const sc = scenes[si];
      const scStart = cursorSec;
      const scBeats = Array.isArray(sc.beats) ? sc.beats : [];

      for (let bi = 0; bi < scBeats.length; bi++) {
        const beat = scBeats[bi];
        const beatId = String((beat && beat.id) || `${sc.id || 's'}.b${bi + 1}`);
        const cue = lookupBeatCue(cuesData, beatId);
        let durSec;
        let leadSec;
        let holdSec;
        let clauses;
        let pauses;

        if (cue) {
          durSec = Number(cue.durSec) || 3.0;
          leadSec = Number(cue.leadSec) || 0;
          holdSec = Number(cue.holdSec) || 0;
          const bStart = cursorSec;
          const vStart = bStart + leadSec;
          clauses = (cue.clauses || []).map((cl, idx) => ({
            index: cl.index != null ? cl.index : idx,
            text: cl.text || '',
            start: roundSec(vStart + Number(cl.beatStartSec || 0)),
            end: roundSec(vStart + Number(cl.beatEndSec || 0)),
            beatStartSec: Number(cl.beatStartSec || 0),
            beatEndSec: Number(cl.beatEndSec || 0),
          }));
          pauses = (cue.pauses || []).map((p, idx) => {
            const pKind = (p.kind && p.kind !== 'pause') ? p.kind : p.pauseKind;
            return {
              index: p.index != null ? p.index : idx,
              sec: Number(p.sec || 0),
              start: roundSec(vStart + Number(p.beatStartSec || 0)),
              end: roundSec(vStart + Number(p.beatEndSec || 0)),
              beatStartSec: Number(p.beatStartSec || 0),
              beatEndSec: Number(p.beatEndSec || 0),
              ...(pKind ? { kind: pKind } : {}),
            };
          });
        } else {
          isDraft = true;
          const dr = draftBeatTiming(beat, Object.assign({}, o, { pointPauseSec }));
          durSec = dr.durSec;
          leadSec = dr.leadSec;
          holdSec = dr.holdSec;
          const vStart = cursorSec + leadSec;
          clauses = dr.clauses.map((cl) => ({
            index: cl.index,
            text: cl.text,
            start: roundSec(vStart + cl.beatStartSec),
            end: roundSec(vStart + cl.beatEndSec),
            beatStartSec: cl.beatStartSec,
            beatEndSec: cl.beatEndSec,
          }));
          pauses = dr.pauses.map((p) => ({
            index: p.index,
            sec: p.sec,
            start: roundSec(vStart + p.beatStartSec),
            end: roundSec(vStart + p.beatEndSec),
            beatStartSec: p.beatStartSec,
            beatEndSec: p.beatEndSec,
            ...(p.kind ? { kind: p.kind } : {}),
          }));
        }

        const beatStart = roundSec(cursorSec);
        const beatEnd = roundSec(beatStart + durSec);
        const voiceStart = roundSec(beatStart + leadSec);
        const lastSpeechOrPause = Math.max(
          voiceStart,
          clauses.length ? clauses[clauses.length - 1].end : voiceStart,
          pauses.length ? pauses[pauses.length - 1].end : voiceStart
        );
        const voiceEnd = roundSec(Math.min(beatEnd, Math.max(voiceStart, lastSpeechOrPause)));

        const timing = {
          index: beats.length,
          sceneIndex: si,
          sceneId: sc.id || `s${String(si + 1).padStart(2, '0')}`,
          sceneLayout: sc.layout || null,
          sceneInitialParts: toList(sc.initialParts),
          id: beatId,
          beat,
          autoLean: !(beat && beat.autoLean === false) && sc.autoLean !== false,
          start: beatStart,
          end: beatEnd,
          dur: roundSec(durSec),
          leadSec: roundSec(leadSec),
          holdSec: roundSec(holdSec),
          voiceStart,
          voiceEnd,
          clauses,
          pauses,
        };

        beats.push(timing);
        beatsById[beatId] = timing;

        for (const p of pauses) {
          if (p.end > p.start + 0.01) {
            const holdEntry = { start: p.start, end: p.end, kind: 'pause', beatId };
            if (p.kind) holdEntry.pauseKind = p.kind;
            holds.push(holdEntry);
          }
        }
        if (beatEnd - voiceEnd > 0.08) {
          const isLastBeatOverall = (si === scenes.length - 1) && (bi === scBeats.length - 1);
          const holdKind = resolveBeatStop(beat)
            ? 'predict'
            : (beat && beat.result)
              ? 'result'
              : isLastBeatOverall
                ? 'closing'
                : 'inter-beat';
          holds.push({ start: voiceEnd, end: beatEnd, kind: holdKind, beatId });
        }

        keyframes.push({ t: beatStart, beatId, kind: 'beat-start' });
        for (const cl of clauses) {
          keyframes.push({ t: roundSec((cl.start + cl.end) * 0.5), beatId, kind: 'clause-mid', clauseIndex: cl.index });
        }
        keyframes.push({ t: roundSec(Math.max(beatStart, beatEnd - 0.12)), beatId, kind: 'beat-end' });

        cursorSec = beatEnd;
      }

      sceneRanges.push({
        id: sc.id || `s${String(si + 1).padStart(2, '0')}`,
        start: roundSec(scStart),
        end: roundSec(cursorSec),
        initialParts: toList(sc.initialParts),
        layout: sc.layout || null,
        autoLean: sc.autoLean !== false,
      });
    }

    const dur = roundSec(Math.max(0.5, cursorSec));
    const episodeAutoLean = (episodeSpec.autoLean !== false) && (o.autoLean !== false);

    // Compile pure-function timelines for part visibility/lifecycle, attention, think stops, and cameras.
    const compiledParts = compileChores(beats, sceneRanges, dur, keyframes, {
      pointPauseSec,
      autoLean: episodeAutoLean,
    });

    holds.sort((a, b) => a.start - b.start);
    keyframes.sort((a, b) => a.t - b.t);

    // Deduplicate identical keyframe timestamps while preserving distinct kinds and distinct provenance flight intervals
    const cleanKeyframes = [];
    const sameProvInterval = (a, b) => (
      a.t0 != null && b.t0 != null && a.t1 != null && b.t1 != null
      && Math.abs(a.t0 - b.t0) < 1e-6 && Math.abs(a.t1 - b.t1) < 1e-6
    );
    for (const kf of keyframes) {
      const prev = cleanKeyframes[cleanKeyframes.length - 1];
      if (prev && Math.abs(prev.t - kf.t) < 0.02 && prev.beatId === kf.beatId && prev.kind === kf.kind) {
        if (kf.kind === 'provenance-mid' && !sameProvInterval(prev, kf)) {
          cleanKeyframes.push(kf);
        }
        continue;
      }
      cleanKeyframes.push(kf);
    }

    const fullTimeline = {
      dur,
      fullDur: dur,
      isDraft,
      pointPauseSec,
      autoLean: episodeAutoLean,
      beats,
      beatsById,
      sceneRanges,
      fullSceneRanges: sceneRanges,
      sceneRange: null,
      fullTimeline: null,
      holds,
      keyframes: cleanKeyframes,
      partOps: compiledParts.partOps,
      focusOps: compiledParts.focusOps,
      focusRanksByScene: compiledParts.focusRanksByScene,
      stateOps: compiledParts.stateOps,
      cameraOps: compiledParts.cameraOps,
      shotOps: compiledParts.shotOps,
      provenanceOps: compiledParts.provenanceOps,
      thinkOps: compiledParts.thinkOps,
      cutawayOps: compiledParts.cutawayOps,
      contrastOps: compiledParts.contrastOps,
      splitOps: compiledParts.splitOps,
      landmarks: compiledParts.landmarks,
      cuePlans: compiledParts.cuePlans,
    };

    const rawSelector = o.sceneRange != null ? o.sceneRange : (o.sceneId || null);
    return rawSelector != null ? applySceneRange(fullTimeline, rawSelector) : fullTimeline;
  }

  function resolveSceneRange(timelineOrRanges, selector) {
    if (selector == null || selector === false) return null;
    const baseTl = (timelineOrRanges && !Array.isArray(timelineOrRanges))
      ? (timelineOrRanges.fullTimeline || timelineOrRanges)
      : null;
    const fullSceneRanges = Array.isArray(timelineOrRanges)
      ? timelineOrRanges
      : (baseTl && Array.isArray(baseTl.fullSceneRanges) ? baseTl.fullSceneRanges : (baseTl && Array.isArray(baseTl.sceneRanges) ? baseTl.sceneRanges : []));
    const computedEnd = fullSceneRanges.length ? Number(fullSceneRanges[fullSceneRanges.length - 1].end || 0) : 0;
    const fullDur = baseTl && Number.isFinite(Number(baseTl.fullDur != null ? baseTl.fullDur : baseTl.dur))
      ? Number(baseTl.fullDur != null ? baseTl.fullDur : baseTl.dur)
      : computedEnd;

    const indexById = new Map();
    for (let i = 0; i < fullSceneRanges.length; i++) {
      const sr = fullSceneRanges[i];
      if (sr && sr.id && !indexById.has(sr.id)) indexById.set(sr.id, i);
    }

    let kind = 'scenes';
    const rawItems = [];

    const pushSceneId = (sid) => {
      const key = String(sid || '').trim();
      if (!key || !indexById.has(key)) {
        throw new Error(`Ink.video: scene "${sid}" not found in episode`);
      }
      const sIdx = indexById.get(key);
      const sr = fullSceneRanges[sIdx];
      rawItems.push({
        id: sr.id,
        sceneIndex: sIdx,
        globalStart: Number(sr.start) || 0,
        globalEnd: Number(sr.end) || 0,
      });
    };

    const pushWindow = (win, idx) => {
      const rawStart = Number(win && win.start);
      const rawEnd = Number(win && win.end);
      if (!Number.isFinite(rawStart) || !Number.isFinite(rawEnd)) {
        throw new Error('Ink.video: sceneRange window requires finite start and end');
      }
      const gStart = roundSec(clamp(rawStart, 0, fullDur));
      const gEnd = roundSec(clamp(rawEnd, 0, fullDur));
      if (!(gEnd > gStart)) {
        throw new Error(`Ink.video: invalid sceneRange window [${rawStart}, ${rawEnd}]`);
      }
      rawItems.push({
        id: (win && win.id) ? String(win.id) : `w${idx + 1}`,
        sceneIndex: null,
        globalStart: gStart,
        globalEnd: gEnd,
      });
    };

    if (typeof selector === 'string') {
      pushSceneId(selector);
    } else if (Array.isArray(selector)) {
      if (selector.length === 0) throw new Error('Ink.video: sceneRange resolved to zero scenes/windows');
      const allWindows = selector.every((x) => isPlainObj(x) && x.start != null && x.end != null);
      if (allWindows) {
        kind = 'windows';
        selector.forEach((w, idx) => pushWindow(w, idx));
      } else {
        for (const item of selector) {
          if (typeof item === 'string') pushSceneId(item);
          else if (isPlainObj(item) && item.id) pushSceneId(item.id);
          else throw new Error(`Ink.video: invalid sceneRange item ${String(item)}`);
        }
      }
    } else if (isPlainObj(selector)) {
      if (selector.sceneId != null && selector.sceneId !== '') {
        pushSceneId(selector.sceneId);
      } else if (Array.isArray(selector.sceneIds) || Array.isArray(selector.scenes)) {
        const list = Array.isArray(selector.sceneIds) ? selector.sceneIds : selector.scenes;
        for (const item of list) {
          if (typeof item === 'string') pushSceneId(item);
          else if (isPlainObj(item) && item.id) pushSceneId(item.id);
          else throw new Error(`Ink.video: invalid sceneRange item ${String(item)}`);
        }
      } else if (selector.first != null) {
        const n = Math.floor(Number(selector.first));
        if (!Number.isFinite(n) || n < 1) {
          throw new Error(`Ink.video: invalid sceneRange.first "${selector.first}"`);
        }
        const count = Math.min(n, fullSceneRanges.length);
        for (let i = 0; i < count; i++) {
          if (fullSceneRanges[i]) pushSceneId(fullSceneRanges[i].id);
        }
      } else if (selector.from != null || selector.to != null) {
        const i0 = selector.from != null ? indexById.get(String(selector.from)) : 0;
        const i1 = selector.to != null ? indexById.get(String(selector.to)) : (fullSceneRanges.length - 1);
        if (i0 == null) throw new Error(`Ink.video: scene "${selector.from}" not found in episode`);
        if (i1 == null) throw new Error(`Ink.video: scene "${selector.to}" not found in episode`);
        if (i1 < i0) throw new Error(`Ink.video: invalid sceneRange from "${selector.from}" to "${selector.to}"`);
        for (let i = i0; i <= i1; i++) {
          if (fullSceneRanges[i]) pushSceneId(fullSceneRanges[i].id);
        }
      } else if (Array.isArray(selector.windows)) {
        kind = 'windows';
        selector.windows.forEach((w, idx) => pushWindow(w, idx));
      } else if (selector.start != null && selector.end != null) {
        kind = 'windows';
        pushWindow(selector, 0);
      } else {
        throw new Error('Ink.video: unrecognized sceneRange selector');
      }
    } else {
      throw new Error('Ink.video: sceneRange selector must be a string, array, or object');
    }

    if (rawItems.length === 0) {
      throw new Error('Ink.video: sceneRange resolved to zero scenes/windows');
    }

    const segments = [];
    let localCursor = 0;
    for (let i = 0; i < rawItems.length; i++) {
      const it = rawItems[i];
      const segDur = roundSec(Math.max(0, it.globalEnd - it.globalStart));
      const localStart = roundSec(localCursor);
      const localEnd = roundSec(localStart + segDur);
      segments.push({
        index: i,
        id: it.id,
        sceneIndex: it.sceneIndex,
        globalStart: roundSec(it.globalStart),
        globalEnd: roundSec(it.globalEnd),
        localStart,
        localEnd,
        dur: segDur,
      });
      localCursor = localEnd;
    }

    const active = !(
      kind === 'scenes'
      && segments.length === fullSceneRanges.length
      && segments.every((seg, idx) => seg.sceneIndex === idx)
    );

    return {
      active,
      kind,
      sceneIds: kind === 'scenes' ? segments.map((s) => s.id) : [],
      segments,
      dur: roundSec(Math.max(0.5, localCursor)),
    };
  }

  function applySceneRange(fullTimeline, selector) {
    if (!fullTimeline || typeof fullTimeline !== 'object') {
      throw new Error('Ink.video.applySceneRange: timeline object required');
    }
    const baseTl = fullTimeline.fullTimeline || fullTimeline;
    if (selector == null || selector === false) return baseTl;
    const range = resolveSceneRange(baseTl, selector);
    if (!range || !range.active) return baseTl;

    const fullRanges = baseTl.fullSceneRanges || baseTl.sceneRanges || [];
    const projectedRanges = [];
    const projectedBeats = [];
    const projectedBeatsById = {};
    const projectedHolds = [];
    const projectedKeyframes = [];
    const projectedShotOps = [];

    for (const seg of range.segments) {
      const delta = seg.localStart - seg.globalStart;
      const srcRange = seg.sceneIndex != null ? fullRanges[seg.sceneIndex] : null;
      projectedRanges.push({
        id: seg.id,
        start: seg.localStart,
        end: seg.localEnd,
        globalStart: seg.globalStart,
        globalEnd: seg.globalEnd,
        sceneIndex: seg.sceneIndex,
        initialParts: srcRange ? (srcRange.initialParts || []).slice() : [],
        layout: srcRange ? srcRange.layout : null,
        autoLean: srcRange ? srcRange.autoLean !== false : baseTl.autoLean !== false,
      });

      const segBeats = (baseTl.beats || []).filter((bt) => (
        seg.sceneIndex != null
          ? bt.sceneIndex === seg.sceneIndex
          : (bt.end > seg.globalStart && bt.start < seg.globalEnd)
      ));
      const segBeatIds = new Set();
      for (const bt of segBeats) {
        segBeatIds.add(bt.id);
        const shiftClamped = (tVal) => roundSec(clamp(Number(tVal) + delta, seg.localStart, seg.localEnd));
        const bStart = seg.sceneIndex != null ? roundSec(bt.start + delta) : shiftClamped(bt.start);
        const bEnd = seg.sceneIndex != null ? roundSec(bt.end + delta) : shiftClamped(bt.end);
        const vStart = roundSec(clamp(bt.voiceStart + delta, bStart, bEnd));
        const vEnd = roundSec(clamp(bt.voiceEnd + delta, vStart, bEnd));
        const shiftedClauses = (bt.clauses || []).map((cl) => ({
          ...cl,
          start: roundSec(clamp(cl.start + delta, bStart, bEnd)),
          end: roundSec(clamp(cl.end + delta, bStart, bEnd)),
        }));
        const shiftedPauses = (bt.pauses || []).map((p) => ({
          ...p,
          start: roundSec(clamp(p.start + delta, bStart, bEnd)),
          end: roundSec(clamp(p.end + delta, bStart, bEnd)),
        }));
        const shiftedBeat = {
          ...bt,
          index: projectedBeats.length,
          start: bStart,
          end: bEnd,
          dur: roundSec(Math.max(0, bEnd - bStart)),
          voiceStart: vStart,
          voiceEnd: vEnd,
          globalStart: bt.start,
          globalEnd: bt.end,
          clauses: shiftedClauses,
          pauses: shiftedPauses,
        };
        projectedBeats.push(shiftedBeat);
        if (!projectedBeatsById[shiftedBeat.id]) projectedBeatsById[shiftedBeat.id] = shiftedBeat;
      }

      for (const h of baseTl.holds || []) {
        if (seg.sceneIndex != null ? !segBeatIds.has(h.beatId) : (h.end <= seg.globalStart || h.start >= seg.globalEnd)) continue;
        const hStart = roundSec(clamp(h.start + delta, seg.localStart, seg.localEnd));
        const hEnd = roundSec(clamp(h.end + delta, seg.localStart, seg.localEnd));
        if (hEnd > hStart) {
          projectedHolds.push({ ...h, start: hStart, end: hEnd });
        }
      }

      for (const kf of baseTl.keyframes || []) {
        const match = seg.sceneIndex != null
          ? segBeatIds.has(kf.beatId)
          : (kf.t >= seg.globalStart && (kf.t < seg.globalEnd || (seg.globalEnd >= baseTl.dur && kf.t <= seg.globalEnd)));
        if (!match) continue;
        const shiftedKf = {
          ...kf,
          t: roundSec(clamp(kf.t + delta, seg.localStart, seg.localEnd)),
        };
        if (kf.t0 != null) shiftedKf.t0 = roundSec(clamp(kf.t0 + delta, seg.localStart, seg.localEnd));
        if (kf.t1 != null) shiftedKf.t1 = roundSec(clamp(kf.t1 + delta, seg.localStart, seg.localEnd));
        projectedKeyframes.push(shiftedKf);
      }

      for (const op of baseTl.shotOps || []) {
        const match = seg.sceneIndex != null
          ? (op.sceneIndex != null ? op.sceneIndex === seg.sceneIndex : segBeatIds.has(op.beatId))
          : (op.t >= seg.globalStart && op.t < seg.globalEnd);
        if (!match) continue;
        projectedShotOps.push({
          ...op,
          t: roundSec(clamp(op.t + delta, seg.localStart, seg.localEnd)),
          globalT: op.t,
        });
      }
    }

    projectedHolds.sort((a, b) => a.start - b.start);
    projectedKeyframes.sort((a, b) => a.t - b.t);
    projectedShotOps.sort((a, b) => a.t - b.t);

    return {
      dur: range.dur,
      fullDur: baseTl.dur,
      isDraft: baseTl.isDraft,
      pointPauseSec: baseTl.pointPauseSec,
      autoLean: baseTl.autoLean,
      beats: projectedBeats,
      beatsById: projectedBeatsById,
      sceneRanges: projectedRanges,
      fullSceneRanges: fullRanges,
      sceneRange: range,
      fullTimeline: baseTl,
      holds: projectedHolds,
      keyframes: projectedKeyframes,
      partOps: baseTl.partOps,
      focusOps: baseTl.focusOps,
      focusRanksByScene: baseTl.focusRanksByScene,
      stateOps: baseTl.stateOps,
      cameraOps: baseTl.cameraOps,
      shotOps: projectedShotOps,
      provenanceOps: baseTl.provenanceOps,
      thinkOps: baseTl.thinkOps,
      cutawayOps: baseTl.cutawayOps,
      contrastOps: baseTl.contrastOps,
      splitOps: baseTl.splitOps,
      landmarks: baseTl.landmarks,
      cuePlans: baseTl.cuePlans,
    };
  }

  function mapLocalToGlobalTime(timeline, localT) {
    if (!timeline || !timeline.sceneRange || !timeline.sceneRange.active) {
      const lt = clamp(Number(localT) || 0, 0, timeline ? timeline.dur : 0);
      return {
        localT: lt,
        globalT: lt,
        segment: null,
        sceneIndex: null,
        maxSceneIndex: null,
        sceneId: null,
      };
    }
    const baseTl = timeline.fullTimeline || timeline;
    const range = timeline.sceneRange;
    const segs = range.segments;
    const lt = clamp(Number(localT) || 0, 0, timeline.dur);
    let seg = segs[segs.length - 1];
    for (let i = 0; i < segs.length - 1; i++) {
      if (lt < segs[i].localEnd) {
        seg = segs[i];
        break;
      }
    }
    const offset = clamp(lt - seg.localStart, 0, seg.dur);
    const globalT = clamp(seg.globalStart + offset, seg.globalStart, seg.globalEnd);
    let maxSceneIndex = seg.sceneIndex;
    let sceneId = seg.sceneIndex != null ? seg.id : null;
    if (maxSceneIndex == null) {
      const fullRanges = baseTl.fullSceneRanges || baseTl.sceneRanges || [];
      if (fullRanges.length) {
        if (globalT < seg.globalEnd) {
          let hit = fullRanges[fullRanges.length - 1];
          for (let i = 0; i < fullRanges.length; i++) {
            if (globalT < fullRanges[i].end) {
              hit = fullRanges[i];
              maxSceneIndex = i;
              break;
            }
          }
          if (maxSceneIndex == null) maxSceneIndex = fullRanges.length - 1;
          sceneId = hit && hit.id ? hit.id : null;
        } else {
          let lastIdx = 0;
          for (let i = 0; i < fullRanges.length; i++) {
            if (fullRanges[i].start < seg.globalEnd) lastIdx = i;
          }
          maxSceneIndex = lastIdx;
          sceneId = fullRanges[lastIdx] ? fullRanges[lastIdx].id : null;
        }
      }
    }
    return {
      localT: lt,
      globalT,
      segment: seg,
      sceneIndex: seg.sceneIndex,
      maxSceneIndex,
      sceneId,
    };
  }

  function findBeatForMapped(fullBeats, globalT, mapped) {
    if (!fullBeats || !fullBeats.length) return null;
    if (mapped && mapped.sceneIndex != null) {
      const segBeats = fullBeats.filter((bt) => bt && bt.sceneIndex === mapped.sceneIndex);
      if (segBeats.length) return findBeatAt(segBeats, globalT);
    } else if (mapped && mapped.maxSceneIndex != null) {
      const allowedBeats = fullBeats.filter((bt) => bt && (bt.sceneIndex == null || bt.sceneIndex <= mapped.maxSceneIndex));
      if (allowedBeats.length) return findBeatAt(allowedBeats, globalT);
    }
    return findBeatAt(fullBeats, globalT);
  }

  const SHOT_MERGE_FIELDS = [
    'target', 'part', 'to', 'show', 'focus', 'spotlight', 'frame', 'twins',
    'zoom', 'scale', 'camera', 'cam', 'dur', 'preset', 'pad', 'fit',
    'pause', 'release', 'retireOthers', 'returnAt', 'returnDur',
    'holdAcrossBeats', 'holdAcrossScenes', 'c', 'spotDim', 'dim', 'glowClass', 'brackets',
    'retireDur', 'breathSec', 'enterDur', 'center',
  ];

  function normalizeShotSpec(sc) {
    if (!sc || sc.shot == null) return null;
    const raw = sc.shot;
    const obj = isPlainObj(raw) ? raw : null;
    const verbRaw = obj ? (obj.verb != null ? obj.verb : (obj.kind != null ? obj.kind : obj.type)) : raw;
    if (typeof verbRaw !== 'string') return null;
    const verb = verbRaw.trim().toLowerCase();
    if (!SHOT_VERBS.includes(verb)) return null;
    const merged = { verb };
    for (const key of SHOT_MERGE_FIELDS) {
      if (obj && obj[key] !== undefined) {
        merged[key] = obj[key];
      } else if (sc[key] !== undefined) {
        merged[key] = sc[key];
      }
    }
    return merged;
  }

  function buildShotCameraSpec(shot, fallbackTarget, defaultHoldAcross) {
    if (shot.camera === false || shot.cam === false) return null;
    const camField = shot.camera !== undefined ? shot.camera : shot.cam;
    if (camField === 'wide' || camField === '*' || (isPlainObj(camField) && camField.wide)) {
      return 'wide';
    }
    if (shot.frame === 'wide' || shot.frame === '*') {
      return 'wide';
    }
    const base = isPlainObj(camField)
      ? Object.assign({}, camField)
      : Array.isArray(camField)
        ? (toRectBox(camField) ? { box: toRectBox(camField) } : {})
        : (isPlainObj(shot.zoom) ? Object.assign({}, shot.zoom) : {});
    if (typeof camField === 'string' && !base.target && !base.to) base.target = camField;
    const zoomNum = parseFiniteNumber(shot.zoom);
    if (typeof shot.zoom === 'string' && zoomNum == null && !base.target && !base.to) base.target = shot.zoom;
    if (zoomNum != null && base.zoom == null) base.zoom = zoomNum;
    const scaleNum = parseFiniteNumber(shot.scale);
    if (scaleNum != null && base.scale == null && base.zoom == null) base.scale = scaleNum;
    if (shot.frame != null && shot.frame !== false) {
      if (typeof shot.frame === 'string') {
        const fStr = shot.frame.trim();
        if (fStr === 'wide' || fStr === '*') return 'wide';
        if (fStr) base.target = fStr;
      } else if (Array.isArray(shot.frame)) {
        const rb = toRectBox(shot.frame);
        if (rb) base.box = rb;
      } else if (isPlainObj(shot.frame)) {
        if (shot.frame.wide) return 'wide';
        const isRectOrCircle = (
          (shot.frame.x != null && shot.frame.y != null && shot.frame.w != null && shot.frame.h != null)
          || (shot.frame.cx != null && shot.frame.cy != null)
        );
        if (isRectOrCircle) {
          const rb = toRectBox(shot.frame);
          if (rb) base.box = rb;
          for (const k of Object.keys(shot.frame)) {
            if (k !== 'x' && k !== 'y' && k !== 'w' && k !== 'h' && k !== 'cx' && k !== 'cy' && k !== 'r') {
              base[k] = shot.frame[k];
            }
          }
        } else {
          Object.assign(base, shot.frame);
        }
      }
    }
    if (base.box != null) {
      const rb = toRectBox(base.box);
      if (rb) base.box = rb;
      else delete base.box;
    }
    if (!base.target && base.to) base.target = base.to;
    if (!base.target && !base.box) base.target = fallbackTarget || null;
    const durNum = parseFiniteNumber(shot.dur);
    if (durNum != null && base.dur == null) base.dur = durNum;
    if (shot.preset != null && base.preset == null) base.preset = shot.preset;
    const padNum = parseFiniteNumber(shot.pad);
    if (padNum != null && base.pad == null) base.pad = padNum;
    const fitNum = parseFiniteNumber(shot.fit);
    if (fitNum != null && base.fit == null) base.fit = fitNum;
    if (shot.brackets != null && base.brackets == null) base.brackets = shot.brackets;
    if (shot.returnAt != null && base.returnAt == null) base.returnAt = shot.returnAt;
    if (shot.returnDur != null && base.returnDur == null) base.returnDur = shot.returnDur;
    if (shot.holdAcrossBeats != null) base.holdAcrossBeats = Boolean(shot.holdAcrossBeats);
    else if (base.holdAcrossBeats == null && defaultHoldAcross != null) base.holdAcrossBeats = Boolean(defaultHoldAcross);
    if (shot.holdAcrossScenes != null) base.holdAcrossScenes = Boolean(shot.holdAcrossScenes);
    return base;
  }

  function buildEventListForBeat(bt) {
    const b = bt.beat || {};
    const events = [];

    // Beat-level initial structural actions happen at beat start (t = bt.start)
    const hasBeatDirectives = b.reveal || b.show || b.retire || b.replace || b.solo || b.dockChip
      || b.cutaway || b.contrast || b.split || b.zoom || b.spotlight != null
      || b.focus != null || b.release || b.unknown || b.rejected || b.chosen || b.camera != null || b.cam != null || b.cues
      || b.shot != null || b.twins != null || b.frame != null || b.provenance != null;
    if (hasBeatDirectives) {
      const beatShot = b.shot != null ? normalizeShotSpec({ shot: b.shot }) : null;
      const skipBeatShowAsReveal = Boolean(beatShot && (beatShot.verb === 'center' || beatShot.verb === 'cut'));
      events.push({
        t: bt.start,
        order: 0,
        spec: {
          reveal: skipBeatShowAsReveal ? b.reveal : (b.reveal || b.show),
          show: b.show,
          retire: b.retire,
          replace: b.replace,
          solo: b.solo,
          dockChip: b.dockChip,
          cutaway: b.cutaway,
          contrast: b.contrast,
          split: b.split,
          zoom: b.zoom,
          spotlight: b.spotlight,
          focus: b.focus,
          release: b.release,
          unknown: b.unknown,
          rejected: b.rejected,
          rejectNote: b.rejectNote,
          rejectTag: b.rejectTag,
          chosen: b.chosen,
          camera: b.camera !== undefined ? b.camera : b.cam,
          cues: b.cues,
          spotDim: b.spotDim,
          dim: b.dim,
          shot: b.shot,
          target: b.target,
          part: b.part,
          to: b.to,
          frame: b.frame,
          twins: b.twins,
          scale: b.scale,
          preset: b.preset,
          pad: b.pad,
          fit: b.fit,
          pause: b.pause,
          retireOthers: b.retireOthers,
          returnAt: b.returnAt,
          returnDur: b.returnDur,
          holdAcrossBeats: b.holdAcrossBeats,
          holdAcrossScenes: b.holdAcrossScenes,
          c: b.c,
          glowClass: b.glowClass,
          brackets: b.brackets,
          retireDur: b.retireDur,
          breathSec: b.breathSec,
          enterDur: b.enterDur,
          center: b.center,
          provenance: b.provenance,
        },
        beat: bt,
      });
    }

    const subCues = Array.isArray(b.subCues) ? b.subCues : [];
    for (let i = 0; i < subCues.length; i++) {
      const sc = subCues[i];
      if (!sc) continue;
      const t = resolveSubCueTime(sc.at, bt, sc.leadAdvance);
      events.push({
        t,
        order: i + 1,
        spec: sc,
        beat: bt,
      });
    }

    events.sort((a, b2) => (a.t !== b2.t ? a.t - b2.t : a.order - b2.order));
    return events;
  }

  function compileChores(beats, sceneRanges, dur, keyframes, compileOpts) {
    const cOpts = compileOpts || {};
    const pointPauseSec = resolvePointPauseSec(cOpts.pointPauseSec);
    const partOps = {};   // partId -> [{ type, t0, t1, ... }]
    const focusOps = [];  // [{ t, targets, glowClass, glowTok, release, spotDim }]
    const stateOps = [];  // [{ t, partId, state, tag }]
    const cameraOps = []; // [{ t0, t1, from, to, isWide, preset, brackets }]
    const shotOps = [];   // [{ t, beatId, verb, target, focus, twins, camTarget, pauseSec }]
    const provenanceOps = []; // [{ t0, t1, from, to, text, c, size, beatId }]
    const thinkOps = [];  // [{ t0, t1, prompt, box, dim, target }]
    const cutawayOps = []; // [{ t0, t1, to, saved }]
    const contrastOps = []; // [{ t0, t1, parts, left, right }]
    const splitOps = [];  // [{ t0, t1, parts, left, right, ratio, gutter, slots }]
    const cutawayStack = [];
    const landmarks = new Set();
    const cuePlans = [];  // [{ t0, t1, plan, beatId }]

    const ensurePart = (id) => {
      if (!partOps[id]) partOps[id] = [];
      return partOps[id];
    };

    const active = new Set();
    const docked = new Set();
    const centeredParts = new Set();
    let activeFocusTargets = [];
    let curSceneIndex = 0;
    let curSceneId = (sceneRanges.length && sceneRanges[0].id) || '_default';

    // Seed any scene 0 initialParts
    if (sceneRanges.length && sceneRanges[0].initialParts) {
      for (const id of sceneRanges[0].initialParts) {
        active.add(id);
        ensurePart(id).push({ type: 'show', t0: 0, t1: 0, sceneIndex: 0, sceneId: curSceneId });
      }
    }

    const pushShow = (id, t0, enterDur, showOpts, sceneMeta) => {
      active.add(id);
      docked.delete(id);
      const isCentered = Boolean(showOpts && showOpts.centered);
      if (isCentered) centeredParts.add(id);
      else centeredParts.delete(id);
      const sMeta = sceneMeta || {};
      const op = {
        type: 'show',
        t0,
        t1: roundSec(t0 + (enterDur || 0)),
        sceneIndex: sMeta.sceneIndex != null ? sMeta.sceneIndex : curSceneIndex,
        sceneId: sMeta.sceneId || curSceneId,
      };
      if (isCentered) op.centered = true;
      if (showOpts && showOpts.layoutOnly) op.layoutOnly = true;
      ensurePart(id).push(op);
    };

    const pushRetire = (id, t0, retireDur, sceneMeta) => {
      active.delete(id);
      docked.delete(id);
      centeredParts.delete(id);
      const rDur = retireDur != null ? Number(retireDur) : DEFAULTS.retireDurSec;
      const sMeta = sceneMeta || {};
      ensurePart(id).push({
        type: 'retire',
        t0,
        t1: roundSec(t0 + rDur),
        drift: DEFAULTS.retireDriftPx,
        sceneIndex: sMeta.sceneIndex != null ? sMeta.sceneIndex : curSceneIndex,
        sceneId: sMeta.sceneId || curSceneId,
      });
    };

    const pushDock = (id, t0, dockCfg, sceneMeta) => {
      active.add(id);
      docked.add(id);
      centeredParts.delete(id);
      const sMeta = sceneMeta || {};
      ensurePart(id).push({
        type: 'dock',
        t0,
        t1: roundSec(t0 + DEFAULTS.retireDurSec),
        dockCfg: isPlainObj(dockCfg) ? dockCfg : { id },
        sceneIndex: sMeta.sceneIndex != null ? sMeta.sceneIndex : curSceneIndex,
        sceneId: sMeta.sceneId || curSceneId,
      });
    };

    const uncenterOtherParts = (keepSet, t0, durSec, sceneMeta) => {
      for (const cid of Array.from(centeredParts)) {
        if (keepSet && keepSet.has(cid)) continue;
        if (!active.has(cid)) {
          centeredParts.delete(cid);
          continue;
        }
        pushShow(cid, t0, durSec != null ? durSec : 0.45, { centered: false, layoutOnly: true }, sceneMeta);
      }
    };

    const emitFocus = (tAt, targetsList, cfg) => {
      const c = cfg || {};
      const isRel = Boolean(c.release);
      const targets = isRel ? [] : dedupList(targetsList);
      const op = {
        t: roundSec(tAt),
        sceneIndex: c.sceneIndex != null ? c.sceneIndex : curSceneIndex,
        sceneId: c.sceneId || curSceneId || '_default',
        targets,
        glowClass: isRel ? null : (c.glowClass || null),
        glowTok: c.glowTok || 'c3',
        release: isRel,
        spotDim: c.spotDim != null ? Number(c.spotDim) : null,
      };
      if (Array.isArray(c.twins)) op.twins = c.twins.slice();
      if (c.shotVerb) op.shotVerb = c.shotVerb;
      if (c.pauseSec != null) op.pauseSec = c.pauseSec;
      if (c.staleClear) op.staleClear = true;
      focusOps.push(op);
      activeFocusTargets = isRel ? [] : targets.slice();
      return op;
    };

    // Track camera state for A -> B -> A parity across beats
    let activeCamTarget = null; // null or camSpec
    let activeCamHoldAcross = false;
    let activeCamFromSubCue = false;

    const pendingTransitions = [];
    const scheduleTransition = (t, run) => {
      pendingTransitions.push({ t: roundSec(t), run });
      pendingTransitions.sort((a, b) => a.t - b.t);
    };
    const flushPendingTransitions = (upToT) => {
      while (pendingTransitions.length && pendingTransitions[0].t <= upToT + 1e-6) {
        const item = pendingTransitions.shift();
        item.run(item.t);
      }
    };
    const runAtEntry = (t0, enterAt, run) => {
      if (enterAt > t0 + 1e-6) scheduleTransition(enterAt, run);
      else run(enterAt);
    };

    const emitCameraWide = (tStart, durOverride, shotVerb, btEnd, sceneMeta) => {
      if (!activeCamTarget) return null;
      const pullDur = durOverride != null
        ? Math.max(0, Number(durOverride))
        : Math.max(1.1, DEFAULTS.cameraDurSec);
      const sMeta = sceneMeta || {};
      const op = {
        t0: roundSec(tStart),
        t1: roundSec(Math.min(btEnd, tStart + pullDur)),
        from: activeCamTarget,
        to: null,
        isWide: true,
        sceneIndex: sMeta.sceneIndex != null ? sMeta.sceneIndex : curSceneIndex,
        sceneId: sMeta.sceneId || curSceneId,
      };
      if (shotVerb) op.shotVerb = shotVerb;
      cameraOps.push(op);
      activeCamTarget = null;
      activeCamHoldAcross = false;
      activeCamFromSubCue = false;
      return op;
    };

    const emitCameraPush = (tStart, cObjIn, fromSubCue, shotVerb, bt) => {
      const cObj = { ...cObjIn };
      const isMacro = cObj.preset === 'macro' || Number(cObj.zoom || cObj.scale) >= 1.6;
      const cDurNum = parseFiniteNumber(cObj.dur);
      const cDur = cDurNum != null ? cDurNum : (isMacro ? DEFAULTS.macroDurSec : DEFAULTS.cameraDurSec);
      const cameraBeat = tStart > bt.end ? findBeatAt(beats, tStart) : bt;
      const cEnd = roundSec(Math.min(cameraBeat.end, tStart + Math.max(0.4, cDur)));
      const pushSceneMeta = { sceneIndex: cameraBeat.sceneIndex, sceneId: cameraBeat.sceneId };
      const op = {
        t0: roundSec(tStart),
        t1: cEnd,
        from: activeCamTarget,
        to: cObj,
        isWide: false,
        brackets: Boolean(cObj.brackets || isMacro),
        sceneIndex: pushSceneMeta.sceneIndex,
        sceneId: pushSceneMeta.sceneId,
      };
      if (shotVerb) op.shotVerb = shotVerb;
      cameraOps.push(op);
      keyframes.push({ t: roundSec(Math.min(cameraBeat.end, cEnd + 0.05)), beatId: cameraBeat.id, kind: 'camera-peak', target: cObj.target || null });
      activeCamTarget = cObj;
      activeCamHoldAcross = Boolean(cObj.holdAcrossBeats);
      activeCamFromSubCue = Boolean(fromSubCue);
      if (cObj.returnAt != null) {
        const retT = resolveSubCueTime(cObj.returnAt, bt, 0);
        if (retT > tStart + 1e-6) {
          const retDurNum = parseFiniteNumber(cObj.returnDur);
          const pullDur = Math.max(1.1, retDurNum != null ? retDurNum : cDur);
          const retSceneIndex = bt.sceneIndex;
          const retSceneId = bt.sceneId;
          scheduleTransition(retT, (atT) => {
            if (activeCamTarget !== cObj) return;
            const retOp = {
              t0: atT,
              t1: roundSec(Math.min(bt.end, atT + pullDur)),
              from: activeCamTarget,
              to: null,
              isWide: true,
              sceneIndex: retSceneIndex,
              sceneId: retSceneId,
            };
            if (shotVerb) retOp.shotVerb = shotVerb;
            cameraOps.push(retOp);
            activeCamTarget = null;
            activeCamHoldAcross = false;
            activeCamFromSubCue = false;
          });
        }
      }
      return op;
    };

    for (let bi = 0; bi < beats.length; bi++) {
      const bt = beats[bi];
      const b = bt.beat || {};
      const btMeta = { sceneIndex: bt.sceneIndex, sceneId: bt.sceneId };
      const isLastBeat = bi === beats.length - 1;
      const isSceneBoundary = bi > 0 && beats[bi - 1].sceneIndex !== bt.sceneIndex;

      if (Array.isArray(b.landmarks)) {
        for (const lm of b.landmarks) landmarks.add(String(lm));
      }

      flushPendingTransitions(bt.start);
      curSceneIndex = bt.sceneIndex;
      curSceneId = bt.sceneId || '_default';

      const heldTarget = isSceneBoundary && activeCamTarget?.holdAcrossScenes === true
        ? activeCamTarget.target || activeCamTarget.to
        : null;

      // Pull back to wide on scene boundaries (unless explicitly held across scenes),
      // or between beats when the prior camera did not opt into holdAcrossBeats.
      if (activeCamTarget && isSceneBoundary && activeCamTarget.holdAcrossScenes !== true) {
        emitCameraWide(bt.start, 0, null, bt.end, btMeta);
      } else if (activeCamTarget && !isSceneBoundary && !activeCamHoldAcross && !(b.camera && b.camera === activeCamTarget)) {
        emitCameraWide(bt.start, null, null, bt.end, btMeta);
      }

      if (isSceneBoundary) {
        const heldPartId = typeof heldTarget === 'string' ? parseFocusTarget(heldTarget).partId : null;
        uncenterOtherParts(heldPartId ? new Set([heldPartId]) : null, bt.start, 0, btMeta);
      }

      // Scene initialParts when entering a new scene
      if (bi === 0 || isSceneBoundary) {
        for (const id of bt.sceneInitialParts || []) {
          if (!active.has(id)) pushShow(id, bt.start, 0, null, btMeta);
        }
      }

      const events = buildEventListForBeat(bt);
      for (const ev of events) {
        flushPendingTransitions(ev.t);
        const sc = ev.spec;
        const t0 = ev.t;
        const shot = normalizeShotSpec(sc);
        const isStructuralShot = Boolean(shot && (shot.verb === 'center' || shot.verb === 'cut'));
        const structuralRevealIds = (isStructuralShot && sc.reveal) ? toList(sc.reveal) : [];
        const structuralRevealSet = new Set(structuralRevealIds);

        if (Array.isArray(sc.landmarks)) {
          for (const lm of sc.landmarks) landmarks.add(String(lm));
        }

        // 1. Sequential transitions: replace / solo / retire / dockChip / reveal
        if (!isStructuralShot && sc.replace && isPlainObj(sc.replace)) {
          const outIds = toList(sc.replace.out);
          const inIds = toList(sc.replace.in);
          const rDur = sc.replace.retireDur != null ? Number(sc.replace.retireDur) : DEFAULTS.retireDurSec;
          const bDur = sc.replace.breathSec != null ? Number(sc.replace.breathSec) : DEFAULTS.breathSec;
          const eDur = sc.replace.enterDur != null ? Number(sc.replace.enterDur) : DEFAULTS.enterDurSec;
          for (const id of outIds) pushRetire(id, t0, rDur);
          const enterAt = roundSec(t0 + (outIds.length ? rDur + bDur : 0));
          if (inIds.length) uncenterOtherParts(null, enterAt, eDur);
          for (const id of inIds) pushShow(id, enterAt, eDur);
        }

        if (!isStructuralShot && sc.solo) {
          const soloObj = isPlainObj(sc.solo) ? sc.solo : null;
          const soloIds = toList(soloObj ? (soloObj.parts || soloObj.in || soloObj.id) : sc.solo);
          const soloSet = new Set(soloIds);
          const rDur = soloObj && soloObj.retireDur != null ? Number(soloObj.retireDur) : DEFAULTS.retireDurSec;
          const bDur = soloObj && soloObj.breathSec != null ? Number(soloObj.breathSec) : DEFAULTS.breathSec;
          const eDur = soloObj && soloObj.enterDur != null ? Number(soloObj.enterDur) : DEFAULTS.enterDurSec;
          const outIds = [];
          for (const curId of Array.from(active)) {
            if (!soloSet.has(curId) && !landmarks.has(curId) && !docked.has(curId)) {
              outIds.push(curId);
            }
          }
          for (const id of outIds) pushRetire(id, t0, rDur);
          const enterAt = roundSec(t0 + (outIds.length ? rDur + bDur : 0));
          if (soloIds.length > 1) uncenterOtherParts(null, t0, 0.45);
          for (const id of soloIds) {
            if (!active.has(id)) pushShow(id, enterAt, outIds.length ? eDur : 0);
          }
        }

        if (sc.retire) {
          const rIds = toList(sc.retire);
          const rDur = sc.retireDur != null ? Number(sc.retireDur) : DEFAULTS.retireDurSec;
          for (const id of rIds) pushRetire(id, t0, rDur);
        }

        if (sc.dockChip) {
          const list = Array.isArray(sc.dockChip) ? sc.dockChip : [sc.dockChip];
          for (const item of list) {
            if (!item) continue;
            const id = isPlainObj(item) ? String(item.id || item.part) : String(item);
            if (id) pushDock(id, t0, item);
          }
        }

        if (!isStructuralShot && sc.reveal) {
          const revIds = toList(sc.reveal);
          const eDur = sc.enterDur != null ? Number(sc.enterDur) : DEFAULTS.revealDurSec;
          const hasNonLandmark = revIds.some((id) => !landmarks.has(id) && !docked.has(id));
          if (hasNonLandmark) uncenterOtherParts(new Set(revIds), t0, eDur);
          for (const id of revIds) {
            if (!active.has(id)) pushShow(id, t0, eDur);
          }
        }

        // 1b. Active cinematography: cutaway (micro-mechanism & back-and-forth switches), contrast, split
        if (!isStructuralShot && sc.cutaway) {
          const isReturn = sc.cutaway === 'return' || (isPlainObj(sc.cutaway) && sc.cutaway.return === true);
          if (isReturn) {
            const popped = cutawayStack.pop();
            if (popped) {
              const hard = Boolean(isPlainObj(sc.cutaway) && sc.cutaway.hardCut);
              const rDur = hard ? 0 : (isPlainObj(sc.cutaway) && sc.cutaway.retireDur != null ? Number(sc.cutaway.retireDur) : 0.35);
              const bDur = hard ? 0 : (isPlainObj(sc.cutaway) && sc.cutaway.breathSec != null ? Number(sc.cutaway.breathSec) : 0.10);
              const eDur = hard ? 0 : (isPlainObj(sc.cutaway) && sc.cutaway.enterDur != null ? Number(sc.cutaway.enterDur) : 0.40);
              for (const id of popped.to) pushRetire(id, t0, rDur);
              const retEnterAt = roundSec(t0 + (popped.to.length ? rDur + bDur : 0));
              for (const id of popped.saved) {
                if (!active.has(id)) pushShow(id, retEnterAt, eDur);
              }
              if (popped.pushedCam && activeCamTarget) {
                const pullDur = Math.max(0.8, DEFAULTS.cameraDurSec);
                cameraOps.push({
                  t0,
                  t1: roundSec(Math.min(bt.end, t0 + pullDur)),
                  from: activeCamTarget,
                  to: popped.prevCam || null,
                  isWide: !popped.prevCam,
                  sceneIndex: bt.sceneIndex,
                  sceneId: bt.sceneId,
                });
                activeCamTarget = popped.prevCam || null;
                activeCamHoldAcross = false;
              }
              keyframes.push({ t: roundSec(Math.min(bt.end, retEnterAt + eDur + 0.05)), beatId: bt.id, kind: 'cutaway-return' });
            }
          } else {
            const cw = isPlainObj(sc.cutaway) ? sc.cutaway : { to: sc.cutaway };
            const toIds = toList(cw.to || cw.parts || cw.target || cw.in);
            const toSet = new Set(toIds);
            const dockIds = toList(cw.dock);
            const dockSet = new Set(dockIds);
            const outIds = cw.from
              ? toList(cw.from).filter((id) => !toSet.has(id))
              : Array.from(active).filter((id) => !toSet.has(id) && !landmarks.has(id) && !docked.has(id));
            const hard = Boolean(cw.hardCut);
            const rDur = hard ? 0 : (cw.retireDur != null ? Number(cw.retireDur) : 0.35);
            const bDur = hard ? 0 : (cw.breathSec != null ? Number(cw.breathSec) : 0.10);
            const eDur = hard ? 0 : (cw.enterDur != null ? Number(cw.enterDur) : 0.45);
            for (const id of outIds) {
              if (dockSet.has(id)) pushDock(id, t0, isPlainObj(cw.dock) ? cw.dock : { id, corner: 'tr' });
              else pushRetire(id, t0, rDur);
            }
            const enterAt = roundSec(t0 + (outIds.length ? rDur + bDur : 0));
            uncenterOtherParts(null, enterAt, eDur);
            for (const id of toIds) {
              if (!active.has(id)) pushShow(id, enterAt, eDur);
            }
            let pushedCam = false;
            const prevCam = activeCamTarget;
            if (cw.camera || cw.zoom) {
              const cwCamRaw = cw.camera || cw.zoom;
              const cwCam = typeof cwCamRaw === 'string' ? { target: cwCamRaw } : { ...cwCamRaw, target: cwCamRaw.target || cwCamRaw.to || toIds[0] };
              const cDur = cwCam.dur != null ? Number(cwCam.dur) : Math.max(0.6, DEFAULTS.cameraDurSec * 0.85);
              cameraOps.push({
                t0: enterAt,
                t1: roundSec(Math.min(bt.end, enterAt + cDur)),
                from: activeCamTarget,
                to: cwCam,
                isWide: false,
                brackets: Boolean(cwCam.brackets || cwCam.preset === 'macro'),
                sceneIndex: bt.sceneIndex,
                sceneId: bt.sceneId,
              });
              activeCamTarget = cwCam;
              activeCamHoldAcross = Boolean(cwCam.holdAcrossBeats);
              pushedCam = true;
            }
            if (cw.focus) {
              emitFocus(enterAt, toList(cw.focus), {
                sceneIndex: bt.sceneIndex,
                sceneId: bt.sceneId || '_default',
                glowClass: cw.glowClass || null,
                glowTok: cw.c || 'c3',
                spotDim: cw.spotDim != null ? Number(cw.spotDim) : null,
              });
            }
            const retT = cw.returnAt != null ? resolveSubCueTime(cw.returnAt, bt, 0) : null;
            cutawayOps.push({
              t0: enterAt,
              t1: retT != null ? retT : bt.end,
              to: toIds.slice(),
              saved: outIds.slice(),
              sceneIndex: bt.sceneIndex,
              sceneId: bt.sceneId,
            });
            keyframes.push({ t: roundSec(Math.min(bt.end, enterAt + eDur + 0.05)), beatId: bt.id, kind: 'cutaway-peak', target: toIds[0] || null });
            if (retT != null && retT > enterAt) {
              for (const id of toIds) pushRetire(id, retT, rDur);
              const restoreAt = roundSec(retT + (toIds.length ? rDur + bDur : 0));
              for (const id of outIds) pushShow(id, restoreAt, eDur);
              if (pushedCam) {
                const pullDur = Math.max(0.8, DEFAULTS.cameraDurSec);
                cameraOps.push({
                  t0: retT,
                  t1: roundSec(Math.min(bt.end, retT + pullDur)),
                  from: activeCamTarget,
                  to: prevCam || null,
                  isWide: !prevCam,
                  sceneIndex: bt.sceneIndex,
                  sceneId: bt.sceneId,
                });
                activeCamTarget = prevCam || null;
                activeCamHoldAcross = false;
              }
              keyframes.push({ t: roundSec(Math.min(bt.end, restoreAt + eDur + 0.05)), beatId: bt.id, kind: 'cutaway-return' });
            } else {
              cutawayStack.push({ saved: outIds.slice(), to: toIds.slice(), prevCam, pushedCam });
            }
          }
        }

        if (!isStructuralShot && sc.contrast) {
          const ct = isPlainObj(sc.contrast) ? sc.contrast : { parts: toList(sc.contrast) };
          const cIds = [];
          if (ct.left) cIds.push(String(ct.left));
          if (ct.right) cIds.push(String(ct.right));
          for (const id of toList(ct.parts)) {
            if (!cIds.includes(id)) cIds.push(id);
          }
          const pairIds = cIds.slice(0, 2);
          const pairSet = new Set(pairIds);
          const rDur = ct.retireDur != null ? Number(ct.retireDur) : 0.4;
          const eDur = ct.enterDur != null ? Number(ct.enterDur) : 0.45;
          if (ct.retireOthers !== false) {
            for (const curId of Array.from(active)) {
              if (!pairSet.has(curId) && !landmarks.has(curId) && !docked.has(curId)) {
                pushRetire(curId, t0, rDur);
              }
            }
          }
          uncenterOtherParts(null, t0, eDur);
          for (const id of pairIds) {
            if (!active.has(id)) pushShow(id, t0, eDur);
          }
          contrastOps.push({
            t0,
            t1: bt.end,
            parts: pairIds,
            left: pairIds[0] || null,
            right: pairIds[1] || null,
            sceneIndex: bt.sceneIndex,
            sceneId: bt.sceneId,
          });
          if (ct.focus) {
            emitFocus(t0, toList(ct.focus), {
              sceneIndex: bt.sceneIndex,
              sceneId: bt.sceneId || '_default',
              glowClass: ct.glowClass || null,
              glowTok: ct.c || 'c3',
              spotDim: ct.dim != null ? Number(ct.dim) : null,
            });
          }
          keyframes.push({ t: roundSec(Math.min(bt.end, t0 + eDur + 0.05)), beatId: bt.id, kind: 'contrast' });
        }

        if (!isStructuralShot && sc.split) {
          const sp = isPlainObj(sc.split) ? sc.split : { parts: toList(sc.split) };
          const sIds = [];
          if (sp.left) sIds.push(String(sp.left));
          if (sp.right) sIds.push(String(sp.right));
          for (const id of toList(sp.parts)) {
            if (!sIds.includes(id)) sIds.push(id);
          }
          const pairIds = sIds.slice(0, 2);
          const pairSet = new Set(pairIds);
          const ratio = clamp(sp.ratio != null ? Number(sp.ratio) : 0.5, 0.25, 0.75);
          const gutter = clamp(sp.gutter != null ? Number(sp.gutter) : 48, 16, 160);
          const safeW = SAFE.x1 - SAFE.x0;
          const safeH = SAFE.y1 - SAFE.y0;
          const availW = safeW - gutter;
          const leftW = Math.round(availW * ratio);
          const rightW = availW - leftW;
          const slots = {
            left: { x: SAFE.x0, y: SAFE.y0, w: leftW, h: safeH },
            right: { x: SAFE.x0 + leftW + gutter, y: SAFE.y0, w: rightW, h: safeH },
          };
          const rDur = sp.retireDur != null ? Number(sp.retireDur) : 0.4;
          const eDur = sp.enterDur != null ? Number(sp.enterDur) : 0.45;
          if (sp.retireOthers !== false) {
            for (const curId of Array.from(active)) {
              if (!pairSet.has(curId) && !landmarks.has(curId) && !docked.has(curId)) {
                pushRetire(curId, t0, rDur);
              }
            }
          }
          uncenterOtherParts(null, t0, eDur);
          for (const id of pairIds) {
            if (!active.has(id)) pushShow(id, t0, eDur);
          }
          splitOps.push({
            t0,
            t1: bt.end,
            parts: pairIds,
            left: pairIds[0] || null,
            right: pairIds[1] || null,
            ratio,
            gutter,
            slots,
            sceneIndex: bt.sceneIndex,
            sceneId: bt.sceneId,
          });
          keyframes.push({ t: roundSec(Math.min(bt.end, t0 + eDur + 0.05)), beatId: bt.id, kind: 'split' });
        }

        // 2. Semantic states: unknown / rejected / chosen / settled
        if (sc.unknown) {
          for (const id of toList(sc.unknown)) {
            if (!active.has(id)) pushShow(id, t0, DEFAULTS.revealDurSec);
            stateOps.push({ t: t0, partId: id, state: 'unknown', sceneIndex: bt.sceneIndex, sceneId: bt.sceneId });
          }
        }
        if (sc.rejected) {
          const list = Array.isArray(sc.rejected) ? sc.rejected : [sc.rejected];
          for (const item of list) {
            if (!item) continue;
            const id = isPlainObj(item) ? String(item.id || item.target) : String(item);
            const noteRaw = isPlainObj(item)
              ? (item.note != null ? item.note : (item.rejectNote != null ? item.rejectNote : item.tag))
              : null;
            const note = noteRaw != null ? String(noteRaw) : (sc.rejectNote != null ? String(sc.rejectNote) : (sc.rejectTag || null));
            if (id) stateOps.push({ t: t0, partId: id, state: 'rejected', tag: note, note, sceneIndex: bt.sceneIndex, sceneId: bt.sceneId });
          }
        }
        if (sc.chosen) {
          for (const id of toList(sc.chosen)) {
            stateOps.push({ t: t0, partId: id, state: 'chosen', sceneIndex: bt.sceneIndex, sceneId: bt.sceneId });
          }
        }
        if (sc.settled) {
          for (const id of toList(sc.settled)) {
            stateOps.push({ t: t0, partId: id, state: 'settled', sceneIndex: bt.sceneIndex, sceneId: bt.sceneId });
          }
        }

        // 3 & 4. Shot verb choreography sugar (center, lean, walk, back, cut) OR standard focus & camera
        let eventFocusFallback = null;
        if (shot) {
          const pauseSec = resolveSubCuePauseSec(shot.pause, pointPauseSec);
          const spObj = isPlainObj(shot.spotlight) ? shot.spotlight : null;
          const shotFocusRaw = shot.focus !== undefined
            ? shot.focus
            : (spObj
              ? (spObj.targets !== undefined ? spObj.targets : (spObj.focus !== undefined ? spObj.focus : spObj.target))
              : (shot.spotlight !== undefined && shot.spotlight !== false ? shot.spotlight : undefined));
          const rawShotTwins = shot.twins != null
            ? shot.twins
            : (spObj && spObj.twins != null ? spObj.twins : null);
          const declaredTwins = dedupList(toList(rawShotTwins));
          const twinsOpt = rawShotTwins != null ? declaredTwins : undefined;
          const effGlowTok = shot.c || (spObj && (spObj.c || spObj.glow)) || 'c3';
          const effGlowClass = shot.glowClass || (spObj && spObj.glowClass) || null;
          const spotDimNum = parseFiniteNumber(shot.spotDim);
          const dimNum = parseFiniteNumber(shot.dim);
          const spSpotDimNum = spObj ? parseFiniteNumber(spObj.spotDim != null ? spObj.spotDim : spObj.dim) : null;
          const effSpotDim = spotDimNum != null ? spotDimNum : (dimNum != null ? dimNum : spSpotDimNum);
          const wantsExplicitRelease = shot.release === true
            || (spObj && spObj.release === true)
            || shot.spotlight === false
            || shotFocusRaw === '*'
            || (Array.isArray(shotFocusRaw) && shotFocusRaw.length === 0 && !declaredTwins.length);
          const shotDur = parseFiniteNumber(shot.dur);
          const isCamDisabled = shot.camera === false || shot.cam === false;
          const hasExplicitShotCam = !isCamDisabled && (
            (shot.frame != null && shot.frame !== false)
            || (shot.camera != null && shot.camera !== false)
            || (shot.cam != null && shot.cam !== false)
            || (shot.zoom != null && shot.zoom !== false)
          );

          let shotTargetOut = null;
          let shotFocusOut = [];
          let shotCamOut = null;

          if (shot.verb === 'center') {
            const hasNonEmptyFocus = shotFocusRaw != null
              && shotFocusRaw !== false
              && shotFocusRaw !== '*'
              && (!Array.isArray(shotFocusRaw) || shotFocusRaw.length > 0);
            const explicitFocus = hasNonEmptyFocus ? toList(shotFocusRaw) : [];
            const focusTargets = dedupList(explicitFocus.concat(declaredTwins));
            const firstFocusPart = extractPartIds(focusTargets)[0] || null;
            const rawTarget = shot.target != null
              ? shot.target
              : (shot.part != null ? shot.part : (shot.to != null ? shot.to : (shot.show != null ? shot.show : firstFocusPart)));
            const targetPartIds = extractPartIds(rawTarget);
            const targetSet = new Set(targetPartIds);
            const rDurNum = parseFiniteNumber(shot.retireDur);
            const bDurNum = parseFiniteNumber(shot.breathSec);
            const eDurNum = parseFiniteNumber(shot.enterDur);
            const rDur = rDurNum != null ? Math.max(0, rDurNum) : DEFAULTS.retireDurSec;
            const bDur = bDurNum != null ? Math.max(0, bDurNum) : DEFAULTS.breathSec;
            const eDur = eDurNum != null ? Math.max(0, eDurNum) : DEFAULTS.enterDurSec;
            const outIds = [];
            if (shot.retireOthers !== false && targetPartIds.length > 0) {
              for (const curId of Array.from(active)) {
                if (!targetSet.has(curId) && !structuralRevealSet.has(curId) && !landmarks.has(curId) && !docked.has(curId)) {
                  outIds.push(curId);
                }
              }
              for (const id of outIds) pushRetire(id, t0, rDur);
            }
            const enterAt = roundSec(t0 + (outIds.length ? rDur + bDur : 0));
            const shouldCenter = targetPartIds.length === 1 && shot.center !== false;
            if (shouldCenter) uncenterOtherParts(targetSet, t0, 0.45);
            for (const id of targetPartIds) {
              if (!active.has(id)) {
                const showDur = outIds.length ? eDur : (eDurNum != null ? eDur : 0);
                pushShow(id, enterAt, showDur, { centered: shouldCenter });
              } else if (shouldCenter && !centeredParts.has(id)) {
                const shiftDur = shotDur != null ? Math.max(0, shotDur) : (t0 <= 1e-4 ? 0 : 0.45);
                pushShow(id, t0, shiftDur, { centered: true, layoutOnly: true });
              } else if (!shouldCenter && centeredParts.has(id)) {
                const shiftDur = shotDur != null ? Math.max(0, shotDur) : 0.45;
                pushShow(id, t0, shiftDur, { centered: false, layoutOnly: true });
              }
            }
            if (structuralRevealIds.length) {
              const revDurNum = parseFiniteNumber(sc.enterDur);
              const revDur = revDurNum != null ? Math.max(0, revDurNum) : DEFAULTS.revealDurSec;
              for (const id of structuralRevealIds) {
                if (!active.has(id)) pushShow(id, enterAt, revDur);
              }
            }

            if (hasExplicitShotCam) {
              const cObj = buildShotCameraSpec(shot, targetPartIds[0] || null, Boolean(shot.holdAcrossBeats));
              if (cObj === 'wide') {
                emitCameraWide(t0, shotDur != null ? Math.max(0.4, shotDur) : null, 'center', bt.end, btMeta);
                shotCamOut = 'wide';
              } else if (cObj && (cObj.target || cObj.box)) {
                runAtEntry(t0, enterAt, (atT) => emitCameraPush(atT, cObj, ev.order > 0, 'center', bt));
                shotCamOut = cObj.target || null;
              }
            } else if (!isCamDisabled) {
              if (activeCamTarget) shotCamOut = 'wide';
              emitCameraWide(t0, shotDur != null ? Math.max(0.4, shotDur) : null, 'center', bt.end, btMeta);
            }

            if (wantsExplicitRelease) {
              emitFocus(t0, [], {
                sceneIndex: bt.sceneIndex,
                sceneId: bt.sceneId || '_default',
                release: true,
                glowTok: effGlowTok,
                spotDim: effSpotDim,
                shotVerb: 'center',
                pauseSec,
              });
            } else if (focusTargets.length > 0) {
              runAtEntry(t0, enterAt, (atT) => emitFocus(atT, focusTargets, {
                sceneIndex: bt.sceneIndex,
                sceneId: bt.sceneId || '_default',
                twins: twinsOpt,
                glowClass: effGlowClass,
                glowTok: effGlowTok,
                spotDim: effSpotDim,
                shotVerb: 'center',
                pauseSec,
              }));
              shotFocusOut = focusTargets.slice();
            } else if (activeFocusTargets.length > 0 && (targetPartIds.length > 0 || outIds.length > 0)) {
              const outSet = new Set(outIds);
              const hasStaleFocus = activeFocusTargets.some((ft) => {
                const parsed = parseFocusTarget(ft);
                if (parsed.kind === 'tag' || parsed.kind === 'scoped') return true;
                if (!parsed.partId) return true;
                if (outSet.has(parsed.partId)) return true;
                if (targetSet.size > 0 && !targetSet.has(parsed.partId)) return true;
                return false;
              });
              if (hasStaleFocus) {
                runAtEntry(t0, enterAt, (atT) => emitFocus(atT, [], {
                  sceneIndex: bt.sceneIndex,
                  sceneId: bt.sceneId || '_default',
                  release: true,
                  staleClear: true,
                  glowTok: effGlowTok,
                  spotDim: effSpotDim,
                  shotVerb: 'center',
                  pauseSec,
                }));
              }
            }
            shotTargetOut = targetPartIds.length === 1 ? targetPartIds[0] : (targetPartIds.length ? targetPartIds.slice() : null);
          } else if (shot.verb === 'lean') {
            const baseFocus = shotFocusRaw !== undefined ? shotFocusRaw : shot.target;
            const hasBaseFocus = baseFocus != null && baseFocus !== false && baseFocus !== '*' && (!Array.isArray(baseFocus) || baseFocus.length > 0);
            const focusTargets = hasBaseFocus
              ? dedupList(toList(baseFocus).concat(declaredTwins))
              : dedupList(declaredTwins);
            const firstFocusPart = extractPartIds(focusTargets)[0] || null;
            const scopedTarget = typeof shot.target === 'string' && shot.target.indexOf(':') > 0
              ? shot.target.trim()
              : null;
            const targetPartFallback = scopedTarget || (typeof shot.target === 'string'
              ? parseFocusTarget(shot.target).partId
              : (extractPartIds(shot.target)[0] || null));
            const frameTarget = typeof shot.frame === 'string' ? shot.frame : null;
            const camTarget = frameTarget || shot.part || targetPartFallback || firstFocusPart;
            if (!isCamDisabled) {
              const cObj = buildShotCameraSpec(shot, camTarget, shot.holdAcrossBeats !== false);
              if (cObj === 'wide') {
                emitCameraWide(t0, shotDur != null ? Math.max(0.4, shotDur) : null, 'lean', bt.end, btMeta);
                shotCamOut = 'wide';
              } else if (cObj && (cObj.target || cObj.box)) {
                emitCameraPush(t0, cObj, ev.order > 0, 'lean', bt);
                shotCamOut = cObj.target || null;
              }
            }
            if (wantsExplicitRelease) {
              emitFocus(t0, [], {
                sceneIndex: bt.sceneIndex,
                sceneId: bt.sceneId || '_default',
                release: true,
                glowTok: effGlowTok,
                spotDim: effSpotDim,
                shotVerb: 'lean',
                pauseSec,
              });
            } else if (focusTargets.length > 0) {
              emitFocus(t0, focusTargets, {
                sceneIndex: bt.sceneIndex,
                sceneId: bt.sceneId || '_default',
                twins: twinsOpt,
                glowClass: effGlowClass,
                glowTok: effGlowTok,
                spotDim: effSpotDim,
                shotVerb: 'lean',
                pauseSec,
              });
              shotFocusOut = focusTargets.slice();
            }
            shotTargetOut = shot.target != null ? shot.target : (camTarget || null);
          } else if (shot.verb === 'walk') {
            const baseFocus = shotFocusRaw !== undefined ? shotFocusRaw : shot.target;
            const hasBaseFocus = baseFocus != null && baseFocus !== false && baseFocus !== '*' && (!Array.isArray(baseFocus) || baseFocus.length > 0);
            const focusTargets = hasBaseFocus
              ? dedupList(toList(baseFocus).concat(declaredTwins))
              : dedupList(declaredTwins);
            if (wantsExplicitRelease) {
              emitFocus(t0, [], {
                sceneIndex: bt.sceneIndex,
                sceneId: bt.sceneId || '_default',
                release: true,
                glowTok: effGlowTok,
                spotDim: effSpotDim,
                shotVerb: 'walk',
                pauseSec,
              });
            } else if (focusTargets.length > 0) {
              emitFocus(t0, focusTargets, {
                sceneIndex: bt.sceneIndex,
                sceneId: bt.sceneId || '_default',
                twins: twinsOpt,
                glowClass: effGlowClass,
                glowTok: effGlowTok,
                spotDim: effSpotDim,
                shotVerb: 'walk',
                pauseSec,
              });
              shotFocusOut = focusTargets.slice();
            }
            if (hasExplicitShotCam) {
              const firstWalkPart = extractPartIds(focusTargets)[0] || null;
              const cObj = buildShotCameraSpec(shot, firstWalkPart, activeCamHoldAcross);
              if (cObj === 'wide') {
                emitCameraWide(t0, shotDur != null ? Math.max(0.4, shotDur) : null, 'walk', bt.end, btMeta);
                shotCamOut = 'wide';
              } else if (cObj && (cObj.target || cObj.box)) {
                emitCameraPush(t0, cObj, ev.order > 0, 'walk', bt);
                shotCamOut = cObj.target || null;
              }
            }
            shotTargetOut = shot.target != null ? shot.target : (focusTargets.length === 1 ? focusTargets[0] : (focusTargets.length ? focusTargets.slice() : null));
          } else if (shot.verb === 'back') {
            if (!isCamDisabled) {
              emitCameraWide(t0, shotDur != null ? Math.max(0.4, shotDur) : null, 'back', bt.end, btMeta);
              shotCamOut = 'wide';
            }
            const hasNewFocus = shotFocusRaw != null
              && shotFocusRaw !== false
              && shotFocusRaw !== '*'
              && (!Array.isArray(shotFocusRaw) || shotFocusRaw.length > 0)
              && !wantsExplicitRelease;
            const nextBackFocus = hasNewFocus
              ? dedupList(toList(shotFocusRaw).concat(declaredTwins))
              : (declaredTwins.length > 0
                ? dedupList(activeFocusTargets.concat(declaredTwins))
                : []);
            if (wantsExplicitRelease) {
              emitFocus(t0, [], {
                sceneIndex: bt.sceneIndex,
                sceneId: bt.sceneId || '_default',
                release: true,
                glowTok: effGlowTok,
                spotDim: effSpotDim,
                shotVerb: 'back',
                pauseSec,
              });
            } else if (nextBackFocus.length > 0) {
              emitFocus(t0, nextBackFocus, {
                sceneIndex: bt.sceneIndex,
                sceneId: bt.sceneId || '_default',
                twins: twinsOpt,
                glowClass: effGlowClass,
                glowTok: effGlowTok,
                spotDim: effSpotDim,
                shotVerb: 'back',
                pauseSec,
              });
              shotFocusOut = nextBackFocus.slice();
            } else {
              shotFocusOut = activeFocusTargets.slice();
            }
            shotTargetOut = shot.target != null ? shot.target : null;
          } else if (shot.verb === 'cut') {
            const rawTo = shot.to != null
              ? shot.to
              : (shot.target != null ? shot.target : (shot.part != null ? shot.part : shot.show));
            const inIds = extractPartIds(rawTo);
            const inSet = new Set(inIds);
            const cutDur = shotDur != null ? Math.max(0, shotDur) : null;
            const rDurNum = parseFiniteNumber(shot.retireDur);
            const bDurNum = parseFiniteNumber(shot.breathSec);
            const eDurNum = parseFiniteNumber(shot.enterDur);
            const rDur = rDurNum != null ? Math.max(0, rDurNum) : (cutDur != null ? cutDur : 0.25);
            const bDur = bDurNum != null ? Math.max(0, bDurNum) : (cutDur != null ? 0 : 0.08);
            const eDur = eDurNum != null ? Math.max(0, eDurNum) : (cutDur != null ? cutDur : 0.30);
            const outIds = [];
            const outCentered = new Map();
            if (inIds.length > 0 && shot.retireOthers !== false) {
              for (const curId of Array.from(active)) {
                if (!inSet.has(curId) && !structuralRevealSet.has(curId) && !landmarks.has(curId) && !docked.has(curId)) {
                  outIds.push(curId);
                  outCentered.set(curId, centeredParts.has(curId));
                }
              }
              for (const id of outIds) pushRetire(id, t0, rDur, btMeta);
            }
            const enterAt = roundSec(t0 + (outIds.length ? rDur + bDur : 0));
            if (inIds.length > 0) {
              uncenterOtherParts(null, t0, cutDur != null ? cutDur : 0.30, btMeta);
            }
            const enteredCutIds = [];
            for (const id of inIds) {
              if (!active.has(id)) {
                pushShow(id, enterAt, eDur, { centered: false }, btMeta);
                if (!landmarks.has(id) && !docked.has(id)) enteredCutIds.push(id);
              } else if (centeredParts.has(id)) {
                pushShow(id, t0, cutDur != null ? cutDur : 0.30, { centered: false, layoutOnly: true }, btMeta);
              }
            }
            if (structuralRevealIds.length) {
              const revDurNum = parseFiniteNumber(sc.enterDur);
              const revDur = revDurNum != null ? Math.max(0, revDurNum) : DEFAULTS.revealDurSec;
              for (const id of structuralRevealIds) {
                if (!active.has(id)) pushShow(id, enterAt, revDur, null, btMeta);
              }
            }

            const captureCamera = () => ({
              target: activeCamTarget,
              holdAcross: activeCamHoldAcross,
              fromSubCue: activeCamFromSubCue,
            });
            let prevCam = captureCamera();
            const cutCamSpec = hasExplicitShotCam
              ? buildShotCameraSpec(shot, inIds[0] || null, Boolean(shot.holdAcrossBeats))
              : null;
            const cutReturnAt = shot.returnAt != null
              ? shot.returnAt
              : (isPlainObj(cutCamSpec) && cutCamSpec.returnAt != null ? cutCamSpec.returnAt : null);
            const cutReturnDur = shot.returnDur != null
              ? shot.returnDur
              : (isPlainObj(cutCamSpec) && cutCamSpec.returnDur != null ? cutCamSpec.returnDur : null);
            let cutChangedCam = false;
            if (hasExplicitShotCam) {
              if (cutCamSpec === 'wide') {
                if (emitCameraWide(t0, cutDur != null ? cutDur : 0.5, 'cut', bt.end, btMeta)) cutChangedCam = true;
                shotCamOut = 'wide';
              } else if (cutCamSpec && (cutCamSpec.target || cutCamSpec.box)) {
                const cObjForPush = Object.assign({}, cutCamSpec);
                if (cutReturnAt != null) delete cObjForPush.returnAt;
                runAtEntry(t0, enterAt, (atT) => {
                  prevCam = captureCamera();
                  emitCameraPush(atT, cObjForPush, ev.order > 0, 'cut', bt);
                });
                cutChangedCam = true;
                shotCamOut = cutCamSpec.target || null;
              }
            } else if (!isCamDisabled && inIds.length > 0) {
              if (activeCamTarget) shotCamOut = 'wide';
              if (emitCameraWide(t0, cutDur != null ? cutDur : 0.5, 'cut', bt.end, btMeta)) cutChangedCam = true;
            }

            const hasExplicitCutFocus = shotFocusRaw != null && shotFocusRaw !== false && !wantsExplicitRelease;
            const focusTargets = hasExplicitCutFocus
              ? dedupList(toList(shotFocusRaw).concat(declaredTwins))
              : dedupList(declaredTwins);
            if (wantsExplicitRelease) {
              emitFocus(t0, [], {
                sceneIndex: bt.sceneIndex,
                sceneId: bt.sceneId || '_default',
                release: true,
                glowTok: effGlowTok,
                spotDim: effSpotDim,
                shotVerb: 'cut',
                pauseSec,
              });
            } else if (focusTargets.length > 0) {
              runAtEntry(t0, enterAt, (atT) => emitFocus(atT, focusTargets, {
                sceneIndex: bt.sceneIndex,
                sceneId: bt.sceneId || '_default',
                twins: twinsOpt,
                glowClass: effGlowClass,
                glowTok: effGlowTok,
                spotDim: effSpotDim,
                shotVerb: 'cut',
                pauseSec,
              }));
              shotFocusOut = focusTargets.slice();
            } else if (activeFocusTargets.length > 0 && inIds.length > 0) {
              runAtEntry(t0, enterAt, (atT) => emitFocus(atT, [], {
                sceneIndex: bt.sceneIndex,
                sceneId: bt.sceneId || '_default',
                release: true,
                staleClear: true,
                glowTok: effGlowTok,
                spotDim: effSpotDim,
                shotVerb: 'cut',
                pauseSec,
              }));
            }

            const returnsCamera = inIds.length > 0 || cutChangedCam;
            if (cutReturnAt != null && (returnsCamera || focusTargets.length > 0)) {
              let retT = resolveSubCueTime(cutReturnAt, bt, 0);
              if (retT >= bt.end && (outIds.length || enteredCutIds.length)) {
                retT = Math.min(bt.end - 0.0001, Math.max(enterAt + 0.0001, bt.end - 0.05));
              }
              if (retT > enterAt + 1e-6) {
                const initialCutFocusSet = new Set(focusTargets);
                const cutRetDurNum = parseFiniteNumber(cutReturnDur);
                const pullDur = Math.max(0.4, cutRetDurNum != null ? cutRetDurNum : (cutDur != null ? cutDur : DEFAULTS.cameraDurSec));
                scheduleTransition(retT, (atT) => {
                  const toRetire = enteredCutIds.filter((id) => active.has(id) && !landmarks.has(id) && !docked.has(id));
                  const retiredCutSet = new Set(toRetire);
                  const hasCutawayFocus = activeFocusTargets.length > 0 && activeFocusTargets.some((ft) => {
                    if (initialCutFocusSet.has(ft)) return true;
                    const parsed = parseFocusTarget(ft);
                    return Boolean(parsed.partId && retiredCutSet.has(parsed.partId));
                  });
                  const restoreDelay = toRetire.length ? rDur + bDur : 0;
                  const returnSpan = restoreDelay + (outIds.length ? eDur : 0);
                  // Keep the return inside the beat even when it starts at 'end'.
                  const available = Math.max(0, bt.end - atT - 0.0001);
                  const timeScale = returnSpan > available ? available / returnSpan : 1;
                  for (const id of toRetire) pushRetire(id, atT, rDur * timeScale, btMeta);
                  const restoreAt = roundSec(atT + restoreDelay * timeScale);
                  for (const id of outIds) {
                    const wasCentered = Boolean(outCentered.get(id));
                    if (!active.has(id)) {
                      pushShow(id, restoreAt, eDur * timeScale, { centered: wasCentered }, btMeta);
                    } else if (wasCentered !== centeredParts.has(id)) {
                      pushShow(id, restoreAt, eDur * timeScale, { centered: wasCentered, layoutOnly: true }, btMeta);
                    }
                  }
                  if (returnsCamera) {
                    if (activeCamTarget !== prevCam.target) {
                      const priorTarget = prevCam.target;
                      const prevIsMacro = Boolean(priorTarget && (priorTarget.brackets || priorTarget.preset === 'macro' || Number(priorTarget.zoom || priorTarget.scale) >= 1.6));
                      cameraOps.push({
                        t0: atT,
                        t1: roundSec(Math.min(bt.end, atT + pullDur)),
                        from: activeCamTarget,
                        to: priorTarget,
                        isWide: !priorTarget,
                        brackets: prevIsMacro,
                        shotVerb: 'cut',
                        sceneIndex: bt.sceneIndex,
                        sceneId: bt.sceneId,
                      });
                    }
                    activeCamTarget = prevCam.target;
                    activeCamHoldAcross = prevCam.target ? prevCam.holdAcross : false;
                    activeCamFromSubCue = prevCam.target ? prevCam.fromSubCue : false;
                  }
                  if (hasCutawayFocus) {
                    emitFocus(atT, [], {
                      sceneIndex: bt.sceneIndex,
                      sceneId: bt.sceneId || '_default',
                      release: true,
                      staleClear: true,
                      glowTok: effGlowTok,
                      spotDim: effSpotDim,
                      shotVerb: 'cut',
                      pauseSec,
                    });
                  }
                });
              }
            }
            shotTargetOut = inIds.length === 1 ? inIds[0] : (inIds.length ? inIds.slice() : null);
          }

          shotOps.push({
            t: roundSec(t0),
            beatId: bt.id,
            sceneIndex: bt.sceneIndex,
            sceneId: bt.sceneId,
            verb: shot.verb,
            target: shotTargetOut,
            focus: shotFocusOut,
            twins: declaredTwins,
            camTarget: shotCamOut,
            pauseSec,
          });
          eventFocusFallback = shotFocusOut[0] || (typeof shotTargetOut === 'string' ? shotTargetOut : (Array.isArray(shotTargetOut) ? shotTargetOut[0] : null));
        } else {
          // 3. Attention focus & release (supports focus, spotlight shorthand, and twins)
          const spObj = isPlainObj(sc.spotlight) ? sc.spotlight : null;
          const rawFocusSpec = sc.focus !== undefined
            ? sc.focus
            : (spObj ? (spObj.targets !== undefined ? spObj.targets : (spObj.focus !== undefined ? spObj.focus : spObj.target)) : sc.spotlight);
          const rawTwins = sc.twins !== undefined ? sc.twins : (spObj && spObj.twins !== undefined ? spObj.twins : undefined);
          const hasDeclaredTwins = rawTwins != null;
          const declaredTwins = dedupList(toList(rawTwins));
          const isRelease = sc.release === true
            || (spObj && spObj.release === true)
            || sc.spotlight === false
            || rawFocusSpec === '*'
            || (Array.isArray(rawFocusSpec) && rawFocusSpec.length === 0 && !declaredTwins.length);
          const effSpotDim = sc.spotDim != null ? Number(sc.spotDim) : (spObj && (spObj.dim != null || spObj.spotDim != null) ? Number(spObj.spotDim != null ? spObj.spotDim : spObj.dim) : null);
          const effGlowTok = sc.c || (spObj && (spObj.c || spObj.glow)) || 'c3';
          const effGlowClass = sc.glowClass || (spObj && spObj.glowClass) || null;
          const scPauseSec = resolveSubCuePauseSec(sc.pause, pointPauseSec);
          let resolvedFocusTargets = [];
          if (isRelease) {
            emitFocus(t0, [], {
              sceneIndex: bt.sceneIndex,
              sceneId: bt.sceneId || '_default',
              release: true,
              glowTok: effGlowTok,
              spotDim: effSpotDim,
              pauseSec: scPauseSec,
            });
          } else if ((rawFocusSpec != null && rawFocusSpec !== false) || declaredTwins.length > 0) {
            resolvedFocusTargets = (rawFocusSpec != null && rawFocusSpec !== false)
              ? dedupList(toList(rawFocusSpec).concat(declaredTwins))
              : declaredTwins.slice();
            emitFocus(t0, resolvedFocusTargets, {
              sceneIndex: bt.sceneIndex,
              sceneId: bt.sceneId || '_default',
              twins: hasDeclaredTwins ? declaredTwins : undefined,
              glowClass: effGlowClass,
              glowTok: effGlowTok,
              spotDim: effSpotDim,
              pauseSec: scPauseSec,
            });
          }

          // 4. Camera moves (supports camera, cam, zoom, frame, and spotlight.zoom; zoom:true targets first focused part; release returns A->B->A)
          let camSpec = sc.camera !== undefined
            ? sc.camera
            : (sc.cam !== undefined
              ? sc.cam
              : (sc.zoom !== undefined
                ? sc.zoom
                : (sc.frame !== undefined
                  ? sc.frame
                  : (spObj
                    ? (spObj.camera !== undefined
                      ? spObj.camera
                      : (spObj.cam !== undefined
                        ? spObj.cam
                        : (spObj.zoom !== undefined ? spObj.zoom : spObj.frame)))
                    : null))));
          if (sc.camera === false || sc.cam === false) {
            camSpec = false;
          }
          if (camSpec === true) {
            const firstFocusPart = resolvedFocusTargets.map((ft) => parseFocusTarget(ft).partId).find(Boolean);
            camSpec = firstFocusPart || null;
          } else if (camSpec == null && isRelease && ev.order > 0 && activeCamTarget && activeCamFromSubCue) {
            camSpec = 'wide';
          }
          if (camSpec != null && camSpec !== false) {
            if (camSpec === 'wide' || camSpec === '*' || (isPlainObj(camSpec) && camSpec.wide)) {
              const wideDurNum = isPlainObj(camSpec) ? parseFiniteNumber(camSpec.dur) : null;
              const wideDur = wideDurNum != null ? Math.max(1.1, wideDurNum) : null;
              emitCameraWide(t0, wideDur, null, bt.end, btMeta);
            } else {
              const cObj = typeof camSpec === 'string'
                ? { target: camSpec.trim() }
                : Array.isArray(camSpec)
                  ? { box: toRectBox(camSpec) }
                  : { ...camSpec, target: camSpec.target || camSpec.to };
              if (cObj.target || cObj.box) {
                emitCameraPush(t0, cObj, ev.order > 0, null, bt);
              }
            }
          }
          eventFocusFallback = resolvedFocusTargets[0] || (typeof sc.target === 'string' ? sc.target : (typeof sc.to === 'string' ? sc.to : null));
        }

        // 4b. T2-7 provenance.from number travel (single object or array on beat or subCue)
        if (sc.provenance != null) {
          const provList = Array.isArray(sc.provenance) ? sc.provenance : [sc.provenance];
          for (const pr of provList) {
            if (!isPlainObj(pr)) continue;
            const fromKey = typeof pr.from === 'string' && pr.from.trim() ? pr.from.trim() : null;
            const toKey = (typeof pr.to === 'string' && pr.to.trim())
              ? pr.to.trim()
              : ((typeof pr.target === 'string' && pr.target.trim()) ? pr.target.trim() : (eventFocusFallback || null));
            if (!fromKey || !toKey) continue;
            const textRaw = pr.tex != null
              ? pr.tex
              : (pr.text != null
                ? pr.text
                : (pr.value != null ? pr.value : (pr.label != null ? pr.label : (pr.symbol != null ? pr.symbol : ''))));
            const textStr = String(textRaw);
            const explicitTex = pr.tex != null;
            const isMath = Boolean(explicitTex || (Ink.isWholeMathExpression && Ink.isWholeMathExpression(textStr)));
            const tStart = pr.at != null
              ? resolveSubCueTime(pr.at, bt, pr.leadAdvance != null ? pr.leadAdvance : 0)
              : t0;
            const pDur = parsePositiveFinite(pr.dur) || 0.9;
            const tEnd = roundSec(Math.min(dur, Math.max(tStart + 0.05, tStart + pDur)));
            const tok = (typeof pr.c === 'string' && pr.c.trim())
              ? pr.c.trim()
              : ((typeof pr.color === 'string' && pr.color.trim()) ? pr.color.trim() : 'c3');
            const sz = Math.max(34, parsePositiveFinite(pr.size) || 46);
            const arcLift = parseFiniteNumber(pr.arcLift);
            provenanceOps.push({
              t0: roundSec(tStart),
              t1: tEnd,
              from: fromKey,
              to: toKey,
              text: textStr,
              explicitTex,
              isMath,
              c: tok,
              size: sz,
              ...(arcLift != null ? { arcLift } : {}),
              beatId: bt.id,
              sceneIndex: bt.sceneIndex,
              sceneId: bt.sceneId,
            });
            keyframes.push({
              t: roundSec((tStart + tEnd) * 0.5),
              t0: roundSec(tStart),
              t1: tEnd,
              beatId: bt.id,
              kind: 'provenance-mid',
            });
          }
        }

        // 5. Optional compiled Ink.cue overlay cues (fx, travel, mark, annotate, cross)
        if (Array.isArray(sc.cues) && sc.cues.length && Ink.cue && typeof Ink.cue.compile === 'function') {
          const shifted = sc.cues.map((raw) => {
            if (!Array.isArray(raw)) return raw;
            const last = raw[raw.length - 1];
            const hasOpts = raw.length >= 3 && isPlainObj(last);
            const cOpts = hasOpts ? { ...last } : {};
            if (cOpts.at == null) cOpts.at = 0;
            const base = raw.slice(0, hasOpts ? -1 : raw.length);
            base.push(cOpts);
            return base;
          });
          const plan = Ink.cue.compile(shifted, { unifiedDim: true, allowManyMoves: true, endHold: 0 });
          cuePlans.push({ t0, t1: bt.end, plan, beatId: bt.id, sceneIndex: bt.sceneIndex, sceneId: bt.sceneId });
        }

        // 6. Explicit think / predict / compute subCue
        const subStopRaw = sc.think || sc.predict || sc.compute;
        if (subStopRaw) {
          const th = isPlainObj(subStopRaw) ? subStopRaw : (typeof subStopRaw === 'string' ? { prompt: subStopRaw } : {});
          const rawTEnd = sc.until != null ? resolveSubCueTime(sc.until, bt, 0) : bt.end;
          const clampedEnd = Math.min(bt.end, rawTEnd);
          const minT1 = Math.min(bt.end, t0 + Q_HOLD_MIN_SEC);
          const t1 = Math.min(bt.end, Math.max(minT1, clampedEnd));
          const subPrompt = [th.prompt, th.q].map((s) => (typeof s === 'string' ? s.trim() : '')).find(Boolean)
            || (sc.compute ? 'Compute the answer.' : 'What happens next?');
          if (t1 > t0 + 0.1) {
            thinkOps.push({
              t0,
              t1,
              prompt: subPrompt,
              target: th.target || null,
              box: th.box || null,
              dim: th.dim != null ? Number(th.dim) : DEFAULTS.ponderDim,
              badgeC: th.badgeC || 'c3',
              sceneIndex: bt.sceneIndex,
              sceneId: bt.sceneId,
            });
            keyframes.push({ t: roundSec((t0 + t1) * 0.5), beatId: bt.id, kind: 'think-mid' });
          }
        }
      }

      flushPendingTransitions(bt.end);

      // Beat-level think / predict / compute stop (starts at end of last spoken clause so trailing [pause breath] never steals dwell; never bleeds past bt.end)
      const beatStop = resolveBeatStop(b);
      if (beatStop) {
        const lastClause = Array.isArray(bt.clauses) && bt.clauses.length ? bt.clauses[bt.clauses.length - 1] : null;
        const t0 = (lastClause && Number.isFinite(lastClause.end) && lastClause.end < bt.voiceEnd)
          ? lastClause.end
          : bt.voiceEnd;
        const t1 = bt.end;
        const already = thinkOps.some((x) => x.t0 <= t0 + 0.05 && x.t1 >= t1 - 0.05);
        if (!already && t1 > t0 + 0.1) {
          thinkOps.push({
            t0,
            t1,
            prompt: beatStop.prompt,
            target: beatStop.target,
            box: beatStop.box,
            dim: beatStop.dim,
            badgeC: beatStop.badgeC,
            sceneIndex: bt.sceneIndex,
            sceneId: bt.sceneId,
          });
          keyframes.push({ t: roundSec((t0 + t1) * 0.5), beatId: bt.id, kind: 'think-mid' });
        }
      }

      // A -> B -> A parity on the final beat: always pull back wide before closing hold!
      if (isLastBeat && activeCamTarget) {
        const pullDur = Math.max(1.1, DEFAULTS.cameraDurSec);
        const pullStart = Math.max(bt.start, bt.end - Math.max(1.5, bt.holdSec * 0.65) - pullDur);
        cameraOps.push({
          t0: roundSec(pullStart),
          t1: roundSec(Math.min(bt.end, pullStart + pullDur)),
          from: activeCamTarget,
          to: null,
          isWide: true,
          sceneIndex: bt.sceneIndex,
          sceneId: bt.sceneId,
        });
        activeCamTarget = null;
      }
    }

    for (const pid of Object.keys(partOps)) {
      partOps[pid].sort((a, b) => (a.t0 !== b.t0 ? a.t0 - b.t0 : ((a.sceneIndex != null ? a.sceneIndex : 0) - (b.sceneIndex != null ? b.sceneIndex : 0))));
    }
    focusOps.sort((a, b) => (a.t !== b.t ? a.t - b.t : ((a.sceneIndex != null ? a.sceneIndex : 0) - (b.sceneIndex != null ? b.sceneIndex : 0))));

    // W1 Section 2: drop release ops before a cut/retire or episode end, or < outSec + inSec before next focus
    const ftSpec = focusTiming();
    const minReleaseGapSec = ftSpec.outSec + ftSpec.inSec;
    const retireTimes = [];
    for (const ops of Object.values(partOps)) {
      for (const o of ops) {
        if (o && o.type === 'retire') retireTimes.push(o.t0);
      }
    }
    const sceneEndById = Object.create(null);
    const sceneCutTimes = [];
    for (let si = 0; si < sceneRanges.length; si++) {
      const sr = sceneRanges[si];
      if (!sr) continue;
      if (sr.id) sceneEndById[sr.id] = sr.end;
      if (si < sceneRanges.length - 1) sceneCutTimes.push(sr.end);
    }

    const filteredFocusOps = [];
    for (let fi = 0; fi < focusOps.length; fi++) {
      const op = focusOps[fi];
      if (!op) continue;
      if (!op.release || op.staleClear) {
        filteredFocusOps.push(op);
        continue;
      }
      let tn = Infinity;
      for (let fj = fi + 1; fj < focusOps.length; fj++) {
        if (focusOps[fj] && !focusOps[fj].release) {
          tn = focusOps[fj].t;
          break;
        }
      }
      let tc = dur;
      for (const rt of retireTimes) {
        if (rt >= op.t - 1e-6 && rt < tc) tc = rt;
      }
      for (const ct of sceneCutTimes) {
        if (ct >= op.t - 1e-6 && ct < tc) tc = ct;
      }
      if (tc <= tn + 1e-6 || (tn - op.t) < minReleaseGapSec - 1e-6) continue;
      filteredFocusOps.push(op);
    }

    // W1 Section 6: split multi-target non-release focus cues into sequential 1-target slots unless declared twins or comparison (allKnown)
    const splitFocusOps = [];
    const knownFocusByScene = Object.create(null);
    const targetNormKeys = (rawT) => {
      const parsed = parseFocusTarget(rawT);
      const out = [];
      if (rawT != null && rawT !== '') out.push(String(rawT));
      if (parsed.kind === 'tag' && parsed.tag) out.push('tag:' + parsed.tag);
      else if (parsed.kind === 'scoped' && parsed.partId && parsed.subKey) out.push(parsed.partId + ':' + parsed.subKey);
      else if (parsed.kind === 'part' && parsed.partId) out.push('part:' + parsed.partId);
      return out;
    };
    const isTargetKnown = (kSet, rawT) => targetNormKeys(rawT).some((k) => kSet.has(k));
    const markTargetKnown = (kSet, rawT) => {
      for (const k of targetNormKeys(rawT)) kSet.add(k);
    };

    for (let fi = 0; fi < filteredFocusOps.length; fi++) {
      const op = filteredFocusOps[fi];
      if (op.release || !Array.isArray(op.targets) || op.targets.length <= 1) {
        if (!op.release && Array.isArray(op.targets)) {
          const sid = op.sceneId || '_default';
          if (!knownFocusByScene[sid]) knownFocusByScene[sid] = new Set();
          for (const rawT of op.targets) markTargetKnown(knownFocusByScene[sid], rawT);
        }
        splitFocusOps.push({ ...op, allKnown: false });
        continue;
      }
      const sid = op.sceneId || '_default';
      if (!knownFocusByScene[sid]) knownFocusByScene[sid] = new Set();
      const kSet = knownFocusByScene[sid];
      const hasExplicitTwins = Array.isArray(op.twins) && op.twins.length > 0;
      const allKnown = op.targets.length > 0 && op.targets.every((rawT) => isTargetKnown(kSet, rawT));
      const nextOp = fi + 1 < filteredFocusOps.length ? filteredFocusOps[fi + 1] : null;
      const sceneEnd = sceneEndById[sid] != null ? sceneEndById[sid] : dur;
      const winEnd = Math.min(nextOp ? nextOp.t : dur, sceneEnd, dur);
      const avail = Math.max(0, winEnd - op.t);
      const nTargets = op.targets.length;
      if (hasExplicitTwins || allKnown) {
        for (const rawT of op.targets) markTargetKnown(kSet, rawT);
        splitFocusOps.push({ ...op, allKnown: Boolean(allKnown) });
      } else {
        const nSlots = Math.max(1, Math.min(nTargets, Math.floor(avail / 1.5 + 1e-6)));
        const slotDur = avail / nSlots;
        const dropped = nSlots < nTargets ? op.targets.slice(nSlots) : null;
        for (let s = 0; s < nSlots; s++) {
          const tKey = op.targets[s];
          markTargetKnown(kSet, tKey);
          const slotOp = {
            ...op,
            t: roundSec(op.t + s * slotDur),
            targets: [tKey],
            twins: undefined,
            allKnown: false,
          };
          if (dropped && dropped.length) slotOp.droppedTargets = dropped.slice();
          splitFocusOps.push(slotOp);
        }
      }
    }

    focusOps.length = 0;
    for (const op of splitFocusOps) focusOps.push(op);
    focusOps.sort((a, b) => a.t - b.t);
    const focusRanksByScene = {};
    const nextRankByScene = {};
    const targetCandidateKeys = (rawT) => {
      const parsed = parseFocusTarget(rawT);
      const keys = [];
      if (rawT != null && rawT !== '') keys.push(String(rawT));
      if (parsed.kind === 'tag' && parsed.tag) {
        keys.push(parsed.tag, 'eq:' + parsed.tag, '@' + parsed.tag);
      } else if (parsed.kind === 'scoped' && parsed.partId && parsed.subKey) {
        const fq = `${parsed.partId}:${parsed.subKey}`;
        keys.push(fq, '@' + fq);
      } else if (parsed.kind === 'part' && parsed.partId) {
        keys.push(parsed.partId, '@' + parsed.partId);
      }
      return keys;
    };
    for (const op of focusOps) {
      if (!op || op.release || !Array.isArray(op.targets) || !op.targets.length) continue;
      const sid = op.sceneId || '_default';
      if (!focusRanksByScene[sid]) focusRanksByScene[sid] = {};
      const sMap = focusRanksByScene[sid];
      const unassigned = [];
      for (const rawT of op.targets) {
        const cands = targetCandidateKeys(rawT);
        let found = null;
        for (const ck of cands) {
          if (sMap[ck] != null) { found = sMap[ck]; break; }
        }
        if (found == null) unassigned.push(rawT);
      }
      if (unassigned.length > 0) {
        const rankIdx = nextRankByScene[sid] || 0;
        nextRankByScene[sid] = rankIdx + 1;
        for (const rawT of unassigned) {
          for (const ck of targetCandidateKeys(rawT)) {
            if (sMap[ck] == null) sMap[ck] = rankIdx;
          }
        }
      }
    }
    const specHasAuthoredCamera = (ev) => {
      if (!ev) return false;
      if (ev.camera !== undefined || ev.cam !== undefined || ev.zoom !== undefined || ev.frame !== undefined) {
        return true;
      }
      if (isPlainObj(ev.spotlight) && (
        ev.spotlight.camera !== undefined || ev.spotlight.cam !== undefined
        || ev.spotlight.zoom !== undefined || ev.spotlight.frame !== undefined
      )) {
        return true;
      }
      if (isPlainObj(ev.cutaway) && (ev.cutaway.camera != null || ev.cutaway.zoom != null)) {
        return true;
      }
      if (ev.shot != null) {
        const sh = normalizeShotSpec({ shot: ev.shot });
        if (sh && (sh.verb === 'lean' || sh.verb === 'back' || sh.verb === 'center' || sh.verb === 'cut')) {
          return true;
        }
        if (sh && sh.verb === 'walk' && (sh.camera !== undefined || sh.cam !== undefined || sh.zoom !== undefined || sh.frame !== undefined)) {
          return true;
        }
      }
      return false;
    };
    const beatHasAuthoredCamera = (bt) => {
      const b = bt && bt.beat;
      if (!b) return false;
      if (specHasAuthoredCamera(b)) return true;
      const subCues = Array.isArray(b.subCues) ? b.subCues : [];
      return subCues.some((sc) => specHasAuthoredCamera(sc));
    };
    const specHasWideComparison = (ev) => {
      if (!ev) return false;
      const hasRej = Array.isArray(ev.rejected) ? ev.rejected.length > 0 : Boolean(ev.rejected);
      return hasRej || Boolean(ev.contrast) || Boolean(ev.split);
    };
    const beatHasWideComparison = (bt) => {
      const b = bt && bt.beat;
      if (!b) return false;
      if (specHasWideComparison(b)) return true;
      const subCues = Array.isArray(b.subCues) ? b.subCues : [];
      return subCues.some((sc) => specHasWideComparison(sc));
    };

    if (cOpts.autoLean !== false) {
      const authoredCamOps = cameraOps.slice().sort((a, b) => a.t0 - b.t0);
      const isAuthoredCamActiveAt = (tVal) => {
        let last = null;
        for (const op of authoredCamOps) {
          if (op.t0 <= tVal + 1e-6) last = op;
          else break;
        }
        return Boolean(last && !last.isWide);
      };
      const hasAuthoredCamAt = (tVal) => authoredCamOps.some((op) => Math.abs(op.t0 - tVal) <= 1e-4);

      for (let si = 0; si < sceneRanges.length; si++) {
        const sr = sceneRanges[si];
        if (!sr || sr.autoLean === false) continue;
        const scBeats = beats.filter((bt) => bt.sceneIndex === si);
        if (!scBeats.length) continue;

        let lastCandidatePart = null;
        let lastStablePart = null;
        let lastStableT = -Infinity;
        let lastAnyAutoT = -Infinity;
        const activeAutoCandidates = new Set();

        const emitAutoWide = (tAt, durSec, maxEnd, sceneEndWide, extraOpts) => {
          if (!activeAutoCandidates.size && !lastCandidatePart) return;
          const ex = extraOpts || {};
          const t0 = roundSec(tAt);
          const t1 = roundSec(Math.min(maxEnd, t0 + Math.max(0, durSec)));
          cameraOps.push({
            t0,
            t1,
            from: null,
            to: null,
            isWide: true,
            autoLean: true,
            pointPauseSec,
            sceneIndex: si,
            sceneId: sr.id,
            ...(ex.respectCooldown ? { respectCooldown: true } : {}),
            ...(ex.retirePartId ? { retirePartId: ex.retirePartId } : {}),
            ...(sceneEndWide ? { sceneEndWide: true } : {}),
          });
          if (ex.retirePartId) {
            activeAutoCandidates.delete(ex.retirePartId);
            if (lastCandidatePart === ex.retirePartId) lastCandidatePart = null;
            if (lastStablePart === ex.retirePartId) lastStablePart = null;
          } else {
            activeAutoCandidates.clear();
            lastCandidatePart = null;
            lastStablePart = null;
          }
          lastStableT = t0;
          lastAnyAutoT = t0;
        };

        for (let bi = 0; bi < scBeats.length; bi++) {
          const bt = scBeats[bi];
          if (!bt.autoLean || beatHasAuthoredCamera(bt) || beatHasWideComparison(bt)) {
            if (activeAutoCandidates.size > 0) {
              if (!hasAuthoredCamAt(bt.start)) {
                const pullDur = Math.min(DEFAULTS.cameraDurSec, Math.max(0.4, bt.dur * 0.5));
                emitAutoWide(bt.start, pullDur, bt.end, false);
              } else {
                activeAutoCandidates.clear();
                lastCandidatePart = null;
                lastStablePart = null;
              }
            }
            continue;
          }

          if (activeAutoCandidates.size > 0) {
            for (const candPid of Array.from(activeAutoCandidates)) {
              const retOp = (partOps[candPid] || []).find((p) => p.type === 'retire' && p.t0 >= bt.start - 1e-6 && p.t0 < bt.end - 1e-6);
              if (retOp) {
                emitAutoWide(retOp.t0, Math.min(DEFAULTS.cameraDurSec, Math.max(0.4, bt.end - retOp.t0)), bt.end, false, { retirePartId: candPid });
              }
            }
          }

          const beatFocusOps = focusOps.filter((op) => op.t >= bt.start - 1e-6 && op.t < bt.end - 1e-6);
          for (const fop of beatFocusOps) {
            if (isAuthoredCamActiveAt(fop.t)) continue;
            if (fop.release) {
              if (activeAutoCandidates.size > 0) {
                emitAutoWide(fop.t, DEFAULTS.cameraDurSec, bt.end, false, { respectCooldown: !fop.staleClear });
              }
              continue;
            }
            const pIds = extractPartIds(fop.targets);
            if (pIds.length === 0) continue;
            if (pIds.length > 1) {
              if (activeAutoCandidates.size > 0) {
                emitAutoWide(fop.t, DEFAULTS.cameraDurSec, bt.end, false, { respectCooldown: true });
              }
              continue;
            }
            const targetPart = pIds[0];
            const cooldownReady = fop.t - lastStableT >= pointPauseSec - 1e-6;
            if (cooldownReady) {
              if (targetPart === lastStablePart && targetPart === lastCandidatePart) continue;
            } else if (targetPart === lastCandidatePart) {
              continue;
            }

            const toSpec = { target: targetPart, autoLean: true, holdAcrossBeats: true };
            cameraOps.push({
              t0: roundSec(fop.t),
              t1: roundSec(Math.min(sr.end, fop.t + DEFAULTS.cameraDurSec)),
              from: null,
              to: toSpec,
              isWide: false,
              autoLean: true,
              pointPauseSec,
              sceneIndex: si,
              sceneId: sr.id,
            });
            activeAutoCandidates.add(targetPart);
            lastCandidatePart = targetPart;
            lastAnyAutoT = fop.t;
            if (cooldownReady) {
              lastStablePart = targetPart;
              lastStableT = fop.t;
            }
          }

          if (activeAutoCandidates.size > 0 && bi < scBeats.length - 1) {
            for (const candPid of Array.from(activeAutoCandidates)) {
              const lateRet = (partOps[candPid] || []).find((p) => p.type === 'retire' && p.t0 >= lastAnyAutoT - 1e-6 && p.t0 < bt.end - 1e-6);
              if (lateRet) {
                emitAutoWide(lateRet.t0, Math.min(DEFAULTS.cameraDurSec, Math.max(0.4, bt.end - lateRet.t0)), bt.end, false, { retirePartId: candPid });
              }
            }
          }
        }

        if (activeAutoCandidates.size > 0) {
          const lastBeat = scBeats[scBeats.length - 1];
          const pullDur = Math.max(1.1, DEFAULTS.cameraDurSec);
          const minStart = lastAnyAutoT + pointPauseSec;
          if (sr.end - minStart >= 0.35) {
            const preferredStart = Math.max(lastBeat.voiceEnd, lastBeat.end - pullDur - 0.35);
            const maxStart = Math.max(minStart, sr.end - Math.min(pullDur, sr.end - minStart));
            const pullStart = clamp(preferredStart, minStart, maxStart);
            emitAutoWide(pullStart, Math.min(pullDur, sr.end - pullStart), sr.end, true);
          } else if (si < sceneRanges.length - 1) {
            emitAutoWide(sr.end, 0, sr.end, true);
          } else {
            const tailStart = Math.max(lastBeat.start, sr.end - Math.min(pullDur, Math.max(0.25, sr.end - lastAnyAutoT - 0.1)));
            emitAutoWide(tailStart, sr.end - tailStart, sr.end, true);
          }
        }
      }
    }

    stateOps.sort((a, b) => (a.t !== b.t ? a.t - b.t : ((a.sceneIndex != null ? a.sceneIndex : 0) - (b.sceneIndex != null ? b.sceneIndex : 0))));
    cameraOps.sort((a, b) => (a.t0 !== b.t0 ? a.t0 - b.t0 : ((a.sceneIndex != null ? a.sceneIndex : 0) - (b.sceneIndex != null ? b.sceneIndex : 0))));
    shotOps.sort((a, b) => (a.t !== b.t ? a.t - b.t : ((a.sceneIndex != null ? a.sceneIndex : 0) - (b.sceneIndex != null ? b.sceneIndex : 0))));
    provenanceOps.sort((a, b) => a.t0 - b.t0);
    thinkOps.sort((a, b) => a.t0 - b.t0);
    cutawayOps.sort((a, b) => a.t0 - b.t0);
    contrastOps.sort((a, b) => a.t0 - b.t0);
    splitOps.sort((a, b) => a.t0 - b.t0);
    for (const ops of Object.values(partOps)) {
      ops.sort((a, b) => (a.t0 !== b.t0 ? a.t0 - b.t0 : ((a.sceneIndex != null ? a.sceneIndex : 0) - (b.sceneIndex != null ? b.sceneIndex : 0))));
    }

    return { partOps, focusOps, focusRanksByScene, stateOps, cameraOps, shotOps, provenanceOps, thinkOps, cutawayOps, contrastOps, splitOps, landmarks, cuePlans };
  }

  // ---------- Pure Frame Evaluation at Time t ----------
  function resolveAssets(assetsModule, sceneId, ctx) {
    let raw = assetsModule;
    if (isPlainObj(assetsModule) && sceneId && assetsModule[sceneId]) {
      raw = assetsModule[sceneId];
    }
    if (typeof raw === 'function') {
      raw = raw(ctx);
    } else if (raw && typeof raw.build === 'function') {
      raw = raw.build(ctx);
    } else if (raw && typeof raw.createAssets === 'function') {
      raw = raw.createAssets(ctx);
    }
    const obj = isPlainObj(raw) ? raw : {};
    const parts = isPlainObj(obj.parts) ? obj.parts : {};
    const anchors = Object.assign({}, isPlainObj(obj.anchors) ? obj.anchors : {});
    for (const [id, def] of Object.entries(parts)) {
      if (def && isPlainObj(def)) {
        const b = def.box || (def.x != null && def.y != null && def.w != null && def.h != null ? { x: def.x, y: def.y, w: def.w, h: def.h } : null);
        if (b && !anchors[id]) anchors[id] = b;
        if (!b && def.anchor && anchors[def.anchor] && !anchors[id]) anchors[id] = anchors[def.anchor];
      }
    }
    const order = Array.isArray(obj.order) && obj.order.length ? obj.order.map(String) : Object.keys(parts);
    // Append any parts not explicitly listed in order
    for (const id of Object.keys(parts)) {
      if (!order.includes(id)) order.push(id);
    }
    return { raw: obj, parts, anchors, order };
  }

  function evalPartVisibility(partId, ops, t, anchors, initiallyVisible, maxSceneIndex) {
    let visible = Boolean(initiallyVisible);
    let a = visible ? 1 : 0;
    let dx = 0;
    let dy = 0;
    let centerDx = 0;
    let centerDy = 0;
    let docked = false;
    let dockCfg = null;
    let retired = false;
    let retireP = 0;
    let enterP = visible ? 1 : 0;
    let centered = false;
    let enteredAt = initiallyVisible ? 0 : null;
    let nextRetireAt = null;

    const visOps = (maxSceneIndex != null && ops && ops.length)
      ? ops.filter((op) => op && (op.sceneIndex == null || op.sceneIndex <= maxSceneIndex))
      : ops;

    if (visOps && visOps.length) {
      // Evaluate chronologically so back-and-forth show <-> retire switches stay continuous with zero flicker or snap.
      const dir = nearestPlateEdgeVector(anchors[partId]);
      const centerOffset = centerOffsetForBox(anchors[partId]);
      let curVis = Boolean(initiallyVisible);
      let curA = curVis ? 1 : 0;
      let curDx = 0;
      let curDy = 0;
      let curCenterDx = 0;
      let curCenterDy = 0;
      let curDock = false;
      let curDockCfg = null;
      let curRetired = false;
      let curRetireP = 0;
      let curEnterP = curVis ? 1 : 0;
      let curCentered = false;
      let enteredOpIdx = -1;

      const evalOpAt = (op, wasVis, startA, startDx, startDy, startCenterDx, startCenterDy, startEnterP, atT) => {
        if (op.type === 'retire') {
          const span = Math.max(0, op.t1 - op.t0);
          if (span <= 1e-4 || atT >= op.t1) {
            return { vis: false, a: 0, dx: 0, dy: 0, centerDx: startCenterDx, centerDy: startCenterDy, retired: true, retireP: 1, enterP: 0, centered: false };
          }
          const p = clamp((atT - op.t0) / span, 0, 1);
          const u = easeIo(p);
          const drift = op.drift || DEFAULTS.retireDriftPx;
          return {
            vis: true,
            a: mix(startA, 0, u),
            dx: mix(startDx, startDx + dir[0] * drift, u),
            dy: mix(startDy, startDy + dir[1] * drift, u),
            centerDx: startCenterDx,
            centerDy: startCenterDy,
            retired: false,
            retireP: p,
            enterP: 0,
            centered: false,
          };
        }
        const opCentered = Boolean(op.type !== 'dock' && op.centered);
        const goalDx = opCentered ? centerOffset[0] : 0;
        const goalDy = opCentered ? centerOffset[1] : 0;
        const fromDx = wasVis ? startDx : goalDx;
        const fromDy = wasVis ? startDy : goalDy;
        const fromCenterDx = wasVis ? startCenterDx : goalDx;
        const fromCenterDy = wasVis ? startCenterDy : goalDy;
        const span = Math.max(0, op.t1 - op.t0);
        if (span <= 1e-4 || atT >= op.t1) {
          return { vis: true, a: 1, dx: goalDx, dy: goalDy, centerDx: goalDx, centerDy: goalDy, retired: false, retireP: 0, enterP: 1, centered: opCentered };
        }
        const p = clamp((atT - op.t0) / span, 0, 1);
        const u = span >= 0.7 ? easeIo(p) : easeOut(p);
        return {
          vis: true,
          a: mix(startA, 1, u),
          dx: mix(fromDx, goalDx, u),
          dy: mix(fromDy, goalDy, u),
          centerDx: mix(fromCenterDx, goalDx, u),
          centerDy: mix(fromCenterDy, goalDy, u),
          retired: false,
          retireP: 0,
          enterP: (op.layoutOnly && wasVis) ? Math.max(startEnterP, u) : u,
          centered: opCentered,
        };
      };

      for (let i = 0; i < visOps.length; i++) {
        const op = visOps[i];
        if (op.t0 > t + 1e-6) break;
        if (op.type === 'show' || op.type === 'enter' || op.type === 'reveal' || op.type === 'replace') {
          if (!(op.layoutOnly && enteredAt != null && curVis && !curRetired)) {
            enteredAt = op.t0;
            enteredOpIdx = i;
          }
        } else if (op.type === 'dock' && enteredAt == null) {
          enteredAt = op.t0;
          enteredOpIdx = i;
        }
        const nextOp = visOps[i + 1];
        const segEnd = (nextOp && nextOp.t0 <= t + 1e-6) ? nextOp.t0 : t;
        const st = evalOpAt(op, curVis, curA, curDx, curDy, curCenterDx, curCenterDy, curEnterP, segEnd);
        curVis = st.vis;
        curA = st.a;
        curDx = st.dx;
        curDy = st.dy;
        curCenterDx = st.centerDx;
        curCenterDy = st.centerDy;
        curRetired = st.retired;
        curRetireP = st.retireP;
        curEnterP = st.enterP;
        curCentered = st.centered;
        if (op.type === 'dock') {
          curDock = true;
          curDockCfg = op.dockCfg;
        } else {
          curDock = false;
          curDockCfg = null;
        }
      }

      if (enteredAt != null && ops && ops.length) {
        const startSearch = enteredOpIdx >= 0 ? Math.max(0, ops.indexOf(visOps[enteredOpIdx]) + 1) : 0;
        for (let j = startSearch; j < ops.length; j++) {
          if (ops[j].type === 'retire' && ops[j].t0 >= enteredAt - 1e-6) {
            nextRetireAt = ops[j].t0;
            break;
          }
        }
      }

      visible = curVis;
      a = curA;
      dx = curDx;
      dy = curDy;
      centerDx = curCenterDx;
      centerDy = curCenterDy;
      docked = curDock;
      dockCfg = curDockCfg;
      retired = curRetired;
      retireP = curRetireP;
      enterP = curEnterP;
      centered = curCentered;
    } else if (enteredAt != null && ops && ops.length) {
      for (let j = 0; j < ops.length; j++) {
        if (ops[j].type === 'retire' && ops[j].t0 >= enteredAt - 1e-6) {
          nextRetireAt = ops[j].t0;
          break;
        }
      }
    }

    return { visible, a, dx, dy, centerDx, centerDy, docked, dockCfg, retired, retireP, enterP, centered, enteredAt, nextRetireAt };
  }

  function parseFocusTarget(raw) {
    const str = isPlainObj(raw) ? String(raw.target || raw.id || '') : String(raw == null ? '' : raw);
    const s = str.trim();
    if (!s) return { raw: '', kind: 'empty', partId: null, subKey: null, tag: null };
    if (s.startsWith('@')) return { raw: s, kind: 'tag', partId: null, subKey: s, tag: s };
    const col = s.indexOf(':');
    if (col > 0) {
      return {
        raw: s,
        kind: 'scoped',
        partId: s.slice(0, col),
        subKey: s.slice(col + 1),
        tag: null,
      };
    }
    return { raw: s, kind: 'part', partId: s, subKey: null, tag: null };
  }

  function matchSubWeight(keySpec, focusWeights) {
    if (!keySpec || !focusWeights) return 0;
    if (Ink && typeof Ink.matchFocusWeight === 'function') {
      return Ink.matchFocusWeight(keySpec, focusWeights);
    }
    const keys = Array.isArray(keySpec) ? keySpec : String(keySpec).split(/[\s,|]+/).filter(Boolean);
    let best = 0;
    for (const k of keys) {
      if (focusWeights[k] > best) best = focusWeights[k];
      const noAt = k.startsWith('@') ? k.slice(1) : k;
      const withAt = '@' + noAt;
      if (focusWeights[withAt] > best) best = focusWeights[withAt];
      if (k.startsWith('@') && focusWeights[noAt] > best) best = focusWeights[noAt];
    }
    return clamp(best, 0, 1);
  }

  function evalAttentionAt(focusOps, t, dark, maxSceneIndex) {
    const empty = {
      liveByPart: null,
      subWeightsByPart: {},
      tagWeights: {},
      focusWeights: {},
      hasSubTargets: false,
      spotlightActive: false,
      releasing: false,
      dimOthers: 1,
      activeFocusIds: [],
      twins: [],
      hasTwins: false,
      allKnown: false,
      sceneId: null,
      glowClass: null,
      glowTok: 'c3',
      spotDim: null,
    };
    const ops = maxSceneIndex != null
      ? focusOps.filter((op) => op && (op.sceneIndex == null || op.sceneIndex <= maxSceneIndex))
      : focusOps;
    if (!ops.length) return empty;

    let curIdx = -1;
    for (let i = 0; i < ops.length; i++) {
      if (ops[i].t <= t + 1e-6) curIdx = i;
      else break;
    }
    if (curIdx < 0) return empty;

    const ft = focusTiming();
    const THR = 0.002;
    const evalEnv = (e, tau) => {
      if (!e) return 0;
      if (e.D <= 1e-4) return e.goal;
      const p = clamp((tau - e.t0) / e.D, 0, 1);
      return mix(e.v0, e.goal, smootherstep01(p));
    };

    const envs = new Map();
    let dimEnv = { v0: 1, goal: 1, t0: 0, D: 0 };

    for (let i = 0; i <= curIdx; i++) {
      const op = ops[i];
      if (!op) continue;
      if (op.release) {
        for (const [k, e] of Array.from(envs.entries())) {
          const valNow = clamp(evalEnv(e, op.t), 0, 1);
          if (valNow <= THR && e.goal <= THR) envs.delete(k);
          else if (!(e.goal <= THR && e.D > 0)) {
            envs.set(k, { v0: valNow, goal: 0, t0: op.t, D: ft.outSec });
          }
        }
        const dNow = clamp(evalEnv(dimEnv, op.t), 0, 1);
        if (!(dimEnv.goal >= 0.999 && dNow >= 0.999)) {
          dimEnv = { v0: dNow, goal: 1, t0: op.t, D: ft.outSec };
        }
      } else {
        const goalSet = new Set(op.targets || []);
        let isHandoff = false;
        for (const [k, e] of Array.from(envs.entries())) {
          if (goalSet.has(k)) continue;
          const valNow = clamp(evalEnv(e, op.t), 0, 1);
          if (valNow <= THR && e.goal <= THR) {
            envs.delete(k);
          } else {
            if (valNow > THR) isHandoff = true;
            if (!(e.goal <= THR && e.D > 0)) {
              envs.set(k, { v0: valNow, goal: 0, t0: op.t, D: ft.handoffSec });
            }
          }
        }
        const enterDur = isHandoff ? ft.handoffSec : ft.inSec;
        for (const k of goalSet) {
          const prevE = envs.get(k);
          if (prevE && prevE.goal >= 0.999) continue;
          const valNow = prevE ? clamp(evalEnv(prevE, op.t), 0, 1) : 0;
          if (valNow >= 1 - THR) {
            envs.set(k, { v0: 1, goal: 1, t0: op.t, D: 0 });
          } else {
            envs.set(k, { v0: valNow, goal: 1, t0: op.t, D: enterDur });
          }
        }
        const dNow = clamp(evalEnv(dimEnv, op.t), 0, 1);
        const dGoal = op.spotDim != null ? clamp(Number(op.spotDim), 0, 1) : focusDimFor(dark);
        if (Math.abs(dimEnv.goal - dGoal) >= 1e-4) {
          dimEnv = { v0: dNow, goal: dGoal, t0: op.t, D: ft.dimInSec };
        }
      }
    }

    const cur = ops[curIdx];
    const dimOthers = clamp(evalEnv(dimEnv, t), 0, 1);
    const liveMap = new Map();
    const subWeightsByPart = {};
    const tagWeights = {};
    const focusWeights = {};
    let hasSubTargets = false;

    const addTarget = (rawTarget, w) => {
      if (!(w > THR)) return;
      focusWeights[rawTarget] = Math.max(focusWeights[rawTarget] || 0, w);
      const parsed = parseFocusTarget(rawTarget);
      if (parsed.kind === 'tag') {
        tagWeights[parsed.tag] = Math.max(tagWeights[parsed.tag] || 0, w);
        hasSubTargets = true;
      } else if (parsed.kind === 'scoped' && parsed.partId && parsed.subKey) {
        if (!subWeightsByPart[parsed.partId]) subWeightsByPart[parsed.partId] = {};
        subWeightsByPart[parsed.partId][parsed.subKey] = Math.max(subWeightsByPart[parsed.partId][parsed.subKey] || 0, w);
        hasSubTargets = true;
      } else if (parsed.kind === 'part' && parsed.partId) {
        liveMap.set(parsed.partId, Math.max(liveMap.get(parsed.partId) || 0, w));
      }
    };

    for (const [k, e] of envs.entries()) {
      const w = clamp(evalEnv(e, t), 0, 1);
      addTarget(k, w);
    }

    const releasing = Boolean(cur && cur.release);
    if (releasing) {
      return {
        liveByPart: liveMap,
        subWeightsByPart,
        tagWeights,
        focusWeights,
        hasSubTargets,
        spotlightActive: dimOthers < 0.995 || liveMap.size > 0 || hasSubTargets,
        releasing: true,
        dimOthers,
        activeFocusIds: [],
        twins: [],
        hasTwins: false,
        allKnown: false,
        sceneId: cur.sceneId || null,
        glowClass: null,
        glowTok: cur.glowTok || 'c3',
        spotDim: cur.spotDim,
      };
    }

    const twins = Array.isArray(cur.twins) ? cur.twins.slice() : [];
    return {
      liveByPart: liveMap,
      subWeightsByPart,
      tagWeights,
      focusWeights,
      hasSubTargets,
      spotlightActive: cur.targets.length > 0 || dimOthers < 0.995 || liveMap.size > 0 || hasSubTargets,
      releasing: false,
      dimOthers,
      activeFocusIds: cur.targets.slice(),
      twins,
      hasTwins: twins.length > 0,
      allKnown: Boolean(cur.allKnown),
      sceneId: cur.sceneId || null,
      glowClass: cur.glowClass,
      glowTok: cur.glowTok || 'c3',
      spotDim: cur.spotDim,
    };
  }

  const MAT_ID = [1, 0, 0, 1, 0, 0];

  function matMul2D(A, B) {
    return [
      A[0] * B[0] + A[2] * B[1],
      A[1] * B[0] + A[3] * B[1],
      A[0] * B[2] + A[2] * B[3],
      A[1] * B[2] + A[3] * B[3],
      A[0] * B[4] + A[2] * B[5] + A[4],
      A[1] * B[4] + A[3] * B[5] + A[5],
    ];
  }

  function applyMat2D(m, x, y) {
    return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  }

  function advanceMat2D(m, o) {
    if (!o || typeof o !== 'object') return m;
    let local = [1, 0, 0, 1, Number(o.x) || 0, Number(o.y) || 0];
    if (o.rot) {
      const rad = (Number(o.rot) * Math.PI) / 180;
      const ca = Math.cos(rad);
      const sa = Math.sin(rad);
      local = matMul2D(local, [ca, sa, -sa, ca, 0, 0]);
    }
    if (o.scale != null && Number.isFinite(Number(o.scale))) {
      const sc = Number(o.scale);
      local = matMul2D(local, [sc, 0, 0, sc, 0, 0]);
    }
    return matMul2D(m, local);
  }

  function padMeasBox(box) {
    if (!box || typeof box !== 'object') return null;
    const x = Number(box.x);
    const y = Number(box.y);
    const w = Number(box.w);
    const h = Number(box.h);
    if (![x, y, w, h].every(Number.isFinite) || (w <= 0 && h <= 0)) return null;
    const pw = w > 0 ? w : 8;
    const ph = h > 0 ? h : 8;
    const px = w > 0 ? x : x - 4;
    const py = h > 0 ? y : y - 4;
    return { x: px, y: py, w: pw, h: ph };
  }

  function mergeKeyBox(map, key, box) {
    if (!map || !key) return;
    const b = padMeasBox(box);
    if (!b) return;
    const cur = map[key];
    if (!cur) {
      map[key] = b;
      return;
    }
    const x0 = Math.min(cur.x, b.x);
    const y0 = Math.min(cur.y, b.y);
    const x1 = Math.max(cur.x + cur.w, b.x + b.w);
    const y1 = Math.max(cur.y + cur.h, b.y + b.h);
    map[key] = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  function extractScopedFocusKeys(opts, partId) {
    if (!opts || typeof opts !== 'object') return [];
    const out = [];
    const add = (raw) => {
      if (!raw || typeof raw !== 'string') return;
      const s = raw.trim();
      if (!s || s === partId) return;
      const col = s.indexOf(':');
      if (col > 0) {
        if (!out.includes(s)) out.push(s);
      } else if (partId && !s.startsWith('@') && !s.startsWith('id:') && !s.startsWith('g:')) {
        const fq = `${partId}:${s}`;
        if (!out.includes(fq)) out.push(fq);
      }
    };
    if (Array.isArray(opts._focusKeys)) {
      for (const k of opts._focusKeys) add(k);
    }
    if (typeof opts._focusGroup === 'string' && opts._focusGroup.indexOf(':') > 0) {
      add(opts._focusGroup);
    }
    if (typeof opts.focusKey === 'string') {
      add(opts.focusKey);
    }
    return out;
  }

  function bboxPts2D(pts, m) {
    if (!Array.isArray(pts) || !pts.length) return null;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const pt of pts) {
      if (!Array.isArray(pt) || pt.length < 2) continue;
      const px = Number(pt[0]);
      const py = Number(pt[1]);
      if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
      const [tx, ty] = applyMat2D(m, px, py);
      if (tx < x0) x0 = tx;
      if (ty < y0) y0 = ty;
      if (tx > x1) x1 = tx;
      if (ty > y1) y1 = ty;
    }
    if (!Number.isFinite(x0) || !Number.isFinite(y0)) return null;
    return padMeasBox({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
  }

  function parseSvgPathPts(dStr) {
    const nums = String(dStr || '').match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g);
    if (!nums || nums.length < 2) return [];
    const pts = [];
    for (let i = 0; i + 1 < nums.length; i += 2) {
      pts.push([Number(nums[i]), Number(nums[i + 1])]);
    }
    return pts;
  }

  const PRIM_OPT_INDEX = Object.freeze({
    line: 4, arrow: 4, wave: 4, rect: 4, bar: 4,
    arc: 5, wedge: 5,
    circle: 3, ring: 3, dot: 3, pip: 3, brace: 3,
    label: 3, text: 3, tag: 3, note: 3, num: 3, focusNum: 3, math: 3,
    path: 1, poly: 1, crayon: 1, cell: 1, shade: 1,
    plotBox: 4,
  });

  function estimatePrimBox(method, args, mat) {
    const m = mat || MAT_ID;
    const a = args || [];
    if (method === 'line' || method === 'arrow' || method === 'wave') {
      const x1 = Number(a[0]);
      const y1 = Number(a[1]);
      const x2 = Number(a[2]);
      const y2 = Number(a[3]);
      if (![x1, y1, x2, y2].every(Number.isFinite)) return null;
      const st = isPlainObj(a[4]) ? a[4] : {};
      const base = bboxPts2D([[x1, y1], [x2, y2]], m);
      if (!base) return null;
      const pad = method === 'wave' ? Math.abs(Number(st.amp != null ? st.amp : 14)) : (method === 'arrow' ? 12 : 4);
      return { x: base.x - pad, y: base.y - pad, w: base.w + pad * 2, h: base.h + pad * 2 };
    }
    if (method === 'rect' || method === 'plotBox' || method === 'bar') {
      const x = Number(a[0]);
      const y = Number(a[1]);
      const w = Number(a[2]);
      const h = Number(a[3]);
      if (![x, y, w, h].every(Number.isFinite)) return null;
      const st = isPlainObj(a[4]) ? a[4] : {};
      const extraH = method === 'bar' && st.ticks !== false ? 18 : 0;
      return bboxPts2D([[x, y], [x + w, y], [x + w, y + h + extraH], [x, y + h + extraH]], m);
    }
    if (method === 'circle' || method === 'ring' || method === 'dot' || method === 'pip') {
      const cx = Number(a[0]);
      const cy = Number(a[1]);
      const r = Number(a[2]);
      if (![cx, cy, r].every(Number.isFinite) || r <= 0) return null;
      return bboxPts2D([[cx - r, cy - r], [cx + r, cy + r]], m);
    }
    if (method === 'arc' || method === 'wedge') {
      const cx = Number(a[0]);
      const cy = Number(a[1]);
      const r = Number(a[2]);
      const a0 = Number(a[3]);
      const a1 = Number(a[4]);
      if (![cx, cy, r, a0, a1].every(Number.isFinite) || r <= 0) return null;
      const pts = method === 'wedge' ? [[cx, cy]] : [];
      for (let i = 0; i <= 16; i++) {
        const ang = (mix(a0, a1, i / 16) * Math.PI) / 180;
        pts.push([cx + r * Math.cos(ang), cy + r * Math.sin(ang)]);
      }
      return bboxPts2D(pts, m);
    }
    if (method === 'path' || method === 'poly' || method === 'crayon' || method === 'cell' || method === 'shade') {
      const src = a[0];
      const pts = Array.isArray(src) ? src : (typeof src === 'string' ? parseSvgPathPts(src) : []);
      return bboxPts2D(pts, m);
    }
    if (method === 'brace') {
      const x1 = Number(a[0]);
      const x2 = Number(a[1]);
      const y = Number(a[2]);
      if (![x1, x2, y].every(Number.isFinite)) return null;
      const st = isPlainObj(a[3]) ? a[3] : {};
      const span = Math.abs(x2 - x1);
      const d = st.depth != null ? Number(st.depth) : clamp(span * 0.09, 18, 44);
      const sgn = st.dir === 'up' ? -1 : 1;
      return bboxPts2D([[x1, y], [x2, y + sgn * d]], m);
    }
    if (method === 'label' || method === 'text' || method === 'tag' || method === 'note' || method === 'num' || method === 'focusNum' || method === 'math') {
      const x = Number(a[0]);
      const y = Number(a[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      const opt = isPlainObj(a[3]) ? a[3] : {};
      const sc = Math.max(0.01, Math.hypot(m[0], m[1]));
      const defSz = (method === 'num' || method === 'focusNum') ? 180 : (method === 'math' ? 60 : 48);
      const sz = Number(opt.size != null ? opt.size : defSz) * sc;
      const str = String(a[2] != null ? a[2] : '');
      const cleanStr = method === 'math' ? str.replace(/\\[A-Za-z]+/g, 'x').replace(/[{}]/g, '') : str;
      const estW = Math.max(sz * 1.1, cleanStr.length * sz * ((method === 'num' || method === 'focusNum') ? 0.62 : 0.56));
      const estH = sz * 1.15;
      const [sx, sy] = applyMat2D(m, x, y);
      const anchor = opt.anchor || 'middle';
      const bx = anchor === 'start' ? sx : (anchor === 'end' ? sx - estW : sx - estW * 0.5);
      return { x: bx, y: sy - estH * 0.5, w: estW, h: estH };
    }
    if (method === 'axes') {
      const cfg = isPlainObj(a[0]) ? a[0] : {};
      const x = Number(cfg.x);
      const y = Number(cfg.y);
      const w = Number(cfg.w);
      const h = Number(cfg.h);
      if (![x, y, w, h].every(Number.isFinite)) return null;
      return bboxPts2D([[x, y], [x + w, y + h]], m);
    }
    if (method === 'table') {
      const cfg = isPlainObj(a[0]) ? a[0] : {};
      const x = Number(cfg.x);
      const y = Number(cfg.y);
      const rows = Number(cfg.rows) || 0;
      const cols = Number(cfg.cols) || 0;
      const rowH = cfg.rowH != null ? Number(cfg.rowH) : 140;
      if (!Number.isFinite(x) || !Number.isFinite(y) || rows <= 0 || cols <= 0) return null;
      let totalW = 0;
      for (let c = 0; c < cols; c++) {
        totalW += Array.isArray(cfg.colW) ? Number(cfg.colW[Math.min(c, cfg.colW.length - 1)] || 0) : Number(cfg.colW || 0);
      }
      return bboxPts2D([[x, y], [x + totalW, y + rows * rowH]], m);
    }
    return null;
  }

  function makeFocusHelpers(pState, focusRanksFallback, spotDimFallback, dark) {
    const pid = pState.id;
    const baseLive = typeof pState.live === 'number' ? pState.live : 0;
    const weights = pState.focusWeights || {};
    const focusRanks = pState.focusRanks || focusRanksFallback || {};
    const partRank = pState.focusRank != null ? pState.focusRank : (focusRanks[pid] != null ? focusRanks[pid] : (focusRanks['@' + pid] != null ? focusRanks['@' + pid] : null));
    const floor = pState.spotDim != null ? clamp(Number(pState.spotDim), 0, 1) : (spotDimFallback != null ? clamp(Number(spotDimFallback), 0, 1) : focusDimFor(dark));
    const dimVal = pState.spotlightActive ? clamp(pState.dimFloor != null ? pState.dimFloor : floor, 0, 1) : floor;
    const normalizeKey = (k) => {
      if (Array.isArray(k)) return k.map((x) => normalizeKey(x));
      const s = String(k || '');
      return s.startsWith(pid + ':') ? s.slice(pid.length + 1) : s;
    };
    const resolveKeyRank = (key) => {
      if (key == null || key === '') return partRank;
      const nks = normalizeKey(key);
      const arr = Array.isArray(nks) ? nks : [nks];
      for (const k of arr) {
        const ks = String(k || '').trim();
        if (!ks) continue;
        const cands = [`${pid}:${ks}`, `@${pid}:${ks}`, ks, 'eq:' + ks, '@' + ks];
        for (const ck of cands) {
          if (focusRanks[ck] != null) return focusRanks[ck];
        }
      }
      return partRank;
    };
    const liveFn = (key) => {
      if (pState.rejected) return 0;
      if (key == null || key === '') return baseLive;
      if (!pState.hasSubFocus) return baseLive;
      return matchSubWeight(normalizeKey(key), weights);
    };
    const isFocusedFn = (key) => liveFn(key) > 0.002;
    const dimFactorFn = (key) => {
      if (!pState.spotlightActive || pState.rejected) return 1;
      const lv = liveFn(key);
      if (!pState.hasSubFocus && baseLive > 0.002) return 1;
      if (pState.releasing && lv > 0.002) return 1;
      return mix(dimVal, 1, clamp(lv, 0, 1));
    };
    const alphaFn = (_key, baseA = 1) => (baseA == null ? 1 : Number(baseA));
    const dimFn = (key, baseA = 1) => alphaFn(key, baseA);
    const spotFn = (key, opts) => {
      const o2 = opts || {};
      const baseA = o2.a != null ? Number(o2.a) : 1;
      const nks = normalizeKey(key);
      const nksArr = Array.isArray(nks)
        ? nks.filter((x) => x != null && String(x).trim() !== '').map((x) => String(x).trim())
        : [];
      const firstK = Array.isArray(nks) ? String(nksArr[0] || '') : String(nks || '');
      const fg = firstK ? `${pid}:${firstK}` : pid;
      const multiKeys = nksArr.length > 1 ? { _focusKeys: dedupList(nksArr.map((k) => `${pid}:${k}`)) } : {};
      const rk = resolveKeyRank(key);
      if (pState.rejected) {
        return { ...o2, live: 0, a: baseA, _focusGroup: fg, ...multiKeys, _focusRank: rk };
      }
      if (!pState.hasSubFocus) {
        return { ...o2, live: baseLive, a: baseA, _focusGroup: fg, ...multiKeys, _focusRank: rk };
      }
      const lv = liveFn(key);
      return { ...o2, live: lv, a: baseA, dimExempt: false, _spotDimmed: Boolean(pState.spotlightActive && lv <= 0.002), _focusGroup: fg, ...multiKeys, _focusRank: rk };
    };
    const mathSpotFn = (opts) => ({
      ...(opts || {}),
      focusWeights: pState.rejected ? {} : weights,
      focusRanks,
      spotlightActive: pState.rejected ? false : pState.spotlightActive,
      dimExempt: pState.hasSubFocus && !pState.rejected ? false : undefined,
      _focusRank: partRank,
    });
    return {
      live: liveFn,
      isFocused: isFocusedFn,
      dim: dimFn,
      alpha: alphaFn,
      dimFactor: dimFactorFn,
      spot: spotFn,
      mathSpot: mathSpotFn,
      partId: pid,
      focusWeights: weights,
      focusRanks,
      focusRank: partRank,
      focusKeys: pState.focusKeys || [],
      hasSubFocus: Boolean(pState.hasSubFocus),
      spotlightActive: Boolean(pState.spotlightActive),
      dimFloor: floor,
      glowTok: pState.glowTok || 'c3',
    };
  }

  function makeMeasureStage(pal, partId, onKeyBox) {
    const matStack = [MAT_ID];
    const groupAccumStack = [];
    const curMat = () => matStack[matStack.length - 1];
    const recordBox = (keys, box) => {
      const b = padMeasBox(box);
      if (!b) return;
      for (const acc of groupAccumStack) acc.push(b);
      if (keys && keys.length) {
        for (const k of keys) onKeyBox(k, b);
      }
    };
    const mS = {
      pal: pal || { dark: false },
      g(o, fn) {
        if (typeof o === 'function') { fn = o; o = {}; }
        const opts = isPlainObj(o) ? o : {};
        const keys = extractScopedFocusKeys(opts, partId);
        const accum = [];
        matStack.push(advanceMat2D(curMat(), opts));
        groupAccumStack.push(accum);
        try {
          if (typeof fn === 'function') return fn(mS);
        } finally {
          groupAccumStack.pop();
          matStack.pop();
          const u = boxUnion(accum);
          if (u) {
            if (typeof opts._onBox === 'function') opts._onBox(u);
            recordBox(keys, u);
          }
        }
        return undefined;
      },
      dim(_f, fn) { if (typeof fn === 'function') fn(mS); },
      clip(_b, fn) { if (typeof fn === 'function') fn(mS); },
      hero(fn) { if (typeof fn === 'function') fn(mS); },
      withNums(_c, fn) { if (typeof fn === 'function') fn(mS); },
      focus() {},
      focusGlow() {},
      rejectMark() {},
      issue() {},
      transition() {},
      val(_id, x, y, opts) {
        const b = estimatePrimBox('label', [x, y, '00.0', opts], curMat());
        recordBox(extractScopedFocusKeys(opts, partId), b);
        return b;
      },
      sticker(name, x, y, size, opts) {
        const sz = Number(size) || 120;
        const b = bboxPts2D([[x - sz * 0.5, y - sz * 0.5], [x + sz * 0.5, y + sz * 0.5]], curMat());
        recordBox(extractScopedFocusKeys(opts, partId), b);
        return b;
      },
      part(name, x, y, size, params) {
        const fn = Ink._parts && Ink._parts[name];
        const p = isPlainObj(params) ? params : {};
        if (typeof fn === 'function') {
          mS.g({ x, y, ...p }, () => fn(mS, p, size || 100));
        }
      },
      axes(cfg) {
        const c = isPlainObj(cfg) ? cfg : {};
        const x = Number(c.x) || 0;
        const y = Number(c.y) || 0;
        const w = Number(c.w) || 100;
        const h = Number(c.h) || 100;
        const xr = Array.isArray(c.xr) ? c.xr : [0, 1];
        const yr = Array.isArray(c.yr) ? c.yr : [0, 1];
        const xSpan = (xr[1] - xr[0]) || 1;
        const ySpan = (yr[1] - yr[0]) || 1;
        const px = (xv) => x + ((xv - xr[0]) / xSpan) * w;
        const py = (yv) => y + h - ((yv - yr[0]) / ySpan) * h;
        recordBox(extractScopedFocusKeys(c, partId), estimatePrimBox('axes', [c], curMat()));
        return {
          px,
          py,
          curve(fn, st, domain) {
            const [x0, x1] = domain || xr;
            const pts = [];
            for (let i = 0; i <= 24; i++) {
              const xv = mix(x0, x1, i / 24);
              const yv = typeof fn === 'function' ? fn(xv) : 0;
              if (Number.isFinite(yv)) pts.push([px(xv), py(yv)]);
            }
            mS.path(pts, st);
          },
          area(fn, st, domain) {
            const [x0, x1] = domain || xr;
            const pts = [[px(x0), py(yr[0])]];
            for (let i = 0; i <= 24; i++) {
              const xv = mix(x0, x1, i / 24);
              const yv = typeof fn === 'function' ? fn(xv) : 0;
              if (Number.isFinite(yv)) pts.push([px(xv), py(yv)]);
            }
            pts.push([px(x1), py(yr[0])]);
            mS.poly(pts, st);
          },
          dot(xv, yv, st) {
            mS.dot(px(xv), py(yv), (st && st.r) || 8, st);
          },
        };
      },
      table(cfg) {
        const o = isPlainObj(cfg) ? cfg : {};
        const x = Number(o.x) || 0;
        const y = Number(o.y) || 0;
        const rows = Number(o.rows) || 0;
        const cols = Number(o.cols) || 0;
        const rowH = o.rowH != null ? Number(o.rowH) : 140;
        const colW = Array.from({ length: cols }, (_, c) => Number(Array.isArray(o.colW) ? (o.colW[c] != null ? o.colW[c] : o.colW[o.colW.length - 1]) : o.colW));
        const W = colW.reduce((p, q) => p + q, 0);
        const H = rows * rowH;
        const colX = [];
        colW.reduce((acc, cw, c) => { colX[c] = acc; return acc + cw; }, x);
        const box = { x, y, w: W, h: H };
        recordBox(extractScopedFocusKeys(o, partId), estimatePrimBox('table', [o], curMat()));
        return { box, cellBox: (r, c) => ({ x: colX[c], y: y + r * rowH, w: colW[c], h: rowH }) };
      },
    };
    for (const prim of Object.keys(PRIM_OPT_INDEX)) {
      mS[prim] = function (...args) {
        const optIdx = PRIM_OPT_INDEX[prim];
        const st = optIdx >= 0 && isPlainObj(args[optIdx]) ? args[optIdx] : null;
        const b = estimatePrimBox(prim, args, curMat());
        if (b && prim !== 'plotBox') {
          recordBox(extractScopedFocusKeys(st, partId), b);
        } else if (b && st) {
          const keys = extractScopedFocusKeys(st, partId);
          if (keys.length) recordBox(keys, b);
        }
        if (prim === 'brace') {
          const x1 = Number(args[0]) || 0;
          const x2 = Number(args[1]) || 0;
          const y = Number(args[2]) || 0;
          const d = st && st.depth != null ? Number(st.depth) : clamp(Math.abs(x2 - x1) * 0.09, 18, 44);
          return [(x1 + x2) * 0.5, y + (st && st.dir === 'up' ? -1 : 1) * d];
        }
        return b;
      };
    }
    return mS;
  }

  function measurePartKeyBoxes(partId, def, pState, baseCtx, pal) {
    const out = {};
    if (!partId || !def) return out;
    const defObj = isPlainObj(def) ? def : {};
    const helpers = makeFocusHelpers(pState, {}, null, Boolean(pal && pal.dark));
    const partCtx = { ...baseCtx, ...(pState._heldClock || {}), ...helpers };
    const drawState = Object.assign({}, pState, { a: 1, effA: 1, partEffA: 1 });
    const mS = makeMeasureStage(pal, partId, (key, box) => mergeKeyBox(out, key, box));
    partCtx.S = mS;
    try {
      if (defObj.layers && typeof defObj.layers.base === 'function') {
        defObj.layers.base(mS, drawState, partCtx);
      }
      if (typeof def === 'function') {
        def(mS, drawState, partCtx);
      } else {
        if (defObj.layers && typeof defObj.layers.content === 'function') {
          defObj.layers.content(mS, drawState, partCtx);
        }
        if (typeof defObj.draw === 'function') {
          defObj.draw(mS, drawState, partCtx);
        }
        if (defObj.focusNum && defObj.focusNum.focus) {
          const fn = isPlainObj(defObj.focusNum) ? defObj.focusNum : { value: defObj.focusNum };
          const fx = fn.x != null ? fn.x : (pState.box ? pState.box.x + pState.box.w * 0.5 : STAGE_W * 0.5);
          const fy = fn.y != null ? fn.y : (pState.box ? pState.box.y + pState.box.h * 0.5 : STAGE_H * 0.5);
          mS.focusNum(fx, fy, fn.value != null ? fn.value : 0, Object.assign({}, fn, helpers.spot(fn.focus)));
        }
        if (defObj.label && defObj.label.focus) {
          const lb = defObj.label;
          const lx = lb.x != null ? lb.x : (pState.box ? pState.box.x + pState.box.w * 0.5 : STAGE_W * 0.5);
          const ly = lb.y != null ? lb.y : (pState.box ? pState.box.y + pState.box.h * 0.5 : STAGE_H * 0.5);
          mS.label(lx, ly, lb.text != null ? lb.text : lb, Object.assign({}, isPlainObj(lb) ? lb : {}, helpers.spot(lb.focus)));
        }
      }
      if (defObj.layers && typeof defObj.layers.over === 'function') {
        defObj.layers.over(mS, drawState, partCtx);
      }
    } catch {
      // Dry-run measurement skips gracefully if an external scene relies on DOM-only APIs before mount
    }
    return out;
  }

  function makeKeyCaptureStage(S, partId, cam, pState, onLocalKeyBox) {
    if (!S || typeof S !== 'object') return S;
    const capS = Object.create(S);
    const matStack = [MAT_ID];
    const groupBoxStack = [];
    const curMat = () => matStack[matStack.length - 1];
    const sc = (cam && Number(cam.scale)) || 1;
    const cx = (cam && Number(cam.x)) || 0;
    const cy = (cam && Number(cam.y)) || 0;
    const dx = Number(pState && pState.dx) || 0;
    const dy = Number(pState && pState.dy) || 0;

    const toLocalBox = (stageBox) => {
      const b = padMeasBox(stageBox);
      if (!b) return null;
      return {
        x: (b.x - cx) / sc - dx,
        y: (b.y - cy) / sc - dy,
        w: b.w / sc,
        h: b.h / sc,
      };
    };

    const recordLocal = (keys, localBox) => {
      const b = padMeasBox(localBox);
      if (!b) return;
      for (const acc of groupBoxStack) {
        if (acc) acc.push(b);
      }
      if (keys && keys.length) {
        for (const k of keys) onLocalKeyBox(k, b);
      }
    };

    const recordStage = (keys, stageBox) => {
      const lb = toLocalBox(stageBox);
      if (lb) recordLocal(keys, lb);
    };

    capS.g = function (optsIn, fnIn) {
      let opts = optsIn;
      let fn = fnIn;
      if (typeof opts === 'function') {
        fn = opts;
        opts = {};
      }
      const gOpts = isPlainObj(opts) ? { ...opts } : {};
      const keys = extractScopedFocusKeys(gOpts, partId);
      const origOnBox = typeof gOpts._onBox === 'function' ? gOpts._onBox : null;
      let fired = false;
      if (keys.length > 0 || origOnBox) {
        gOpts._onBox = (stageBox) => {
          fired = true;
          if (origOnBox) origOnBox(stageBox);
          if (keys.length > 0) recordStage(keys, stageBox);
        };
      }
      const accum = keys.length > 0 ? [] : null;
      matStack.push(advanceMat2D(curMat(), gOpts));
      groupBoxStack.push(accum);
      try {
        if (typeof S.g === 'function') {
          return S.g(gOpts, () => (typeof fn === 'function' ? fn(capS) : undefined));
        }
        return typeof fn === 'function' ? fn(capS) : undefined;
      } finally {
        groupBoxStack.pop();
        matStack.pop();
        if (keys.length > 0 && !fired && accum && accum.length) {
          const u = boxUnion(accum);
          if (u) recordLocal(keys, u);
        }
      }
    };

    if (typeof S.axes === 'function') {
      capS.axes = function (cfg) {
        const res = S.axes(cfg);
        if (!res || typeof res !== 'object') return res;
        const wrapAxisHelper = (fnName, estFn) => {
          const orig = res[fnName];
          if (typeof orig !== 'function') return;
          res[fnName] = function (...hArgs) {
            const st = fnName === 'dot' ? hArgs[2] : hArgs[1];
            const keys = extractScopedFocusKeys(st, partId);
            if (!keys.length) {
              if (groupBoxStack.length > 0) {
                const est = estFn(hArgs, curMat());
                if (est) recordLocal(null, est);
              }
              return orig.apply(this, hArgs);
            }
            if (typeof S.g === 'function') {
              let fired = false;
              const out = S.g({
                _onBox: (stageBox) => {
                  fired = true;
                  recordStage(keys, stageBox);
                },
              }, () => orig.apply(this, hArgs));
              if (!fired) {
                const est = estFn(hArgs, curMat());
                if (est) recordLocal(keys, est);
              }
              return out;
            }
            const out = orig.apply(this, hArgs);
            const est = estFn(hArgs, curMat());
            if (est) recordLocal(keys, est);
            return out;
          };
        };
        wrapAxisHelper('curve', ([fn, _st, dom], m) => {
          const xr = (cfg && cfg.xr) || [0, 1];
          const [x0, x1] = dom || xr;
          const pts = [];
          for (let i = 0; i <= 24; i++) {
            const xv = mix(x0, x1, i / 24);
            const yv = typeof fn === 'function' ? fn(xv) : 0;
            if (Number.isFinite(yv)) pts.push([res.px(xv), res.py(yv)]);
          }
          return bboxPts2D(pts, m);
        });
        wrapAxisHelper('area', ([fn, _st, dom], m) => {
          const xr = (cfg && cfg.xr) || [0, 1];
          const yr = (cfg && cfg.yr) || [0, 1];
          const [x0, x1] = dom || xr;
          const pts = [[res.px(x0), res.py(yr[0])]];
          for (let i = 0; i <= 24; i++) {
            const xv = mix(x0, x1, i / 24);
            const yv = typeof fn === 'function' ? fn(xv) : 0;
            if (Number.isFinite(yv)) pts.push([res.px(xv), res.py(yv)]);
          }
          pts.push([res.px(x1), res.py(yr[0])]);
          return bboxPts2D(pts, m);
        });
        wrapAxisHelper('dot', ([xv, yv, st], m) => {
          const r = (st && st.r) || 8;
          const pxv = res.px(xv);
          const pyv = res.py(yv);
          return bboxPts2D([[pxv - r, pyv - r], [pxv + r, pyv + r]], m);
        });
        return res;
      };
    }

    for (const [prim, optIdx] of Object.entries(PRIM_OPT_INDEX)) {
      if (typeof S[prim] !== 'function') continue;
      capS[prim] = function (...args) {
        const st = optIdx >= 0 && isPlainObj(args[optIdx]) ? args[optIdx] : null;
        const keys = extractScopedFocusKeys(st, partId);
        if (!keys.length) {
          if (groupBoxStack.length > 0 && prim !== 'plotBox') {
            const est = estimatePrimBox(prim, args, curMat());
            if (est) recordLocal(null, est);
          }
          return S[prim].apply(S, args);
        }
        if (typeof S.g === 'function') {
          let fired = false;
          const res = S.g({
            _onBox: (stageBox) => {
              fired = true;
              recordStage(keys, stageBox);
            },
          }, () => S[prim].apply(S, args));
          if (!fired) {
            const fb = estimatePrimBox(prim, args, curMat());
            if (fb) recordLocal(keys, fb);
          } else if (groupBoxStack.length > 0) {
            const est = estimatePrimBox(prim, args, curMat());
            if (est) {
              for (const acc of groupBoxStack) if (acc) acc.push(est);
            }
          }
          return res;
        }
        const res = S[prim].apply(S, args);
        const fb = estimatePrimBox(prim, args, curMat());
        if (fb) recordLocal(keys, fb);
        return res;
      };
    }

    return capS;
  }

  function resolveCameraSpec(camSpec, anchors) {
    if (!camSpec) return { x: 0, y: 0, scale: 1, cx: STAGE_W * 0.5, cy: STAGE_H * 0.5, active: false, target: null };
    const rawId = camSpec.target || camSpec.to || null;
    const tId = rawId && anchors[rawId]
      ? rawId
      : (rawId && String(rawId).indexOf(':') > 0 ? String(rawId).split(':')[0] : rawId);
    const rawBox = camSpec.box != null ? camSpec.box : (tId ? anchors[tId] : null);
    const box = toRectBox(rawBox);
    if (!box || !(box.w > 0 && box.h > 0)) {
      return { x: 0, y: 0, scale: 1, cx: STAGE_W * 0.5, cy: STAGE_H * 0.5, active: false, target: tId };
    }
    if (Ink.cue && typeof Ink.cue.cameraForBox === 'function') {
      const cam = Ink.cue.cameraForBox(box, camSpec);
      return Object.assign({}, cam, { target: tId, box });
    }
    return { x: 0, y: 0, scale: 1, cx: STAGE_W * 0.5, cy: STAGE_H * 0.5, active: false, target: tId, box };
  }

  function evalCameraAt(cameraOps, t, anchors, fromAnchors = anchors, maxSceneIndex = null) {
    const wide = { x: 0, y: 0, scale: 1, cx: STAGE_W * 0.5, cy: STAGE_H * 0.5, active: false, target: null };
    const ops = maxSceneIndex != null
      ? cameraOps.filter((op) => op && (op.sceneIndex == null || op.sceneIndex <= maxSceneIndex))
      : cameraOps;
    if (!ops.length) return { cam: wide, zoomCam: null, camP: 0, brackets: 0, target: null };

    const lerpPose = (a, b, u, box) => {
      if (Ink.cue && typeof Ink.cue.lerpCamera === 'function') {
        return Ink.cue.lerpCamera(a, b, u, { box });
      }
      const sc = mix(a.scale || 1, b.scale || 1, u);
      const cx = mix(a.cx || STAGE_W * 0.5, b.cx || STAGE_W * 0.5, u);
      const cy = mix(a.cy || STAGE_H * 0.5, b.cy || STAGE_H * 0.5, u);
      return { x: STAGE_W * 0.5 - cx * sc, y: STAGE_H * 0.5 - cy * sc, scale: sc, cx, cy, active: sc > 1.0001 };
    };

    const evalSeg = (seg, evalT, toAnchorSet) => {
      const toCam = seg.effIsWide ? wide : resolveCameraSpec(seg.op.to, toAnchorSet);
      const span = seg.op.t1 - seg.op.t0;
      const rawP = span <= 1e-4 ? 1 : clamp((evalT - seg.op.t0) / span, 0, 1);
      const u = easeIo(rawP);
      const pose = lerpPose(seg.fromCam, toCam, u, seg.effIsWide ? seg.fromCam.box : toCam.box);
      pose.box = seg.effIsWide ? (rawP < 1 ? seg.fromCam.box : null) : toCam.box;
      pose.target = seg.effIsWide ? (rawP < 1 ? seg.fromCam.target : null) : toCam.target;
      return { pose, rawP, toCam };
    };

    let prevSeg = null;
    let lastAutoAcceptedT = -Infinity;
    for (let i = 0; i < ops.length; i++) {
      const op = ops[i];
      if (op.t0 > t + 1e-6) break;
      const poseAtStart = prevSeg ? evalSeg(prevSeg, op.t0, fromAnchors).pose : wide;
      const atWide = !poseAtStart.active && Math.abs((poseAtStart.scale || 1) - 1) <= 1e-4;

      let effIsWide = Boolean(op.isWide);
      if (op.autoLean) {
        if (effIsWide) {
          if (atWide) continue;
          if (op.retirePartId && (!prevSeg || prevSeg.poseTarget !== op.retirePartId)) continue;
          if (op.respectCooldown) {
            const cooldown = op.pointPauseSec != null ? Number(op.pointPauseSec) : POINT_PAUSE_SEC;
            if (op.t0 - lastAutoAcceptedT < cooldown - 1e-6) continue;
          }
          lastAutoAcceptedT = op.t0;
        } else {
          const candCam = resolveCameraSpec(op.to, fromAnchors);
          const zCheck = candCam && candCam.box ? resolveZoomScale(candCam.box, op.to) : { isNoop: true, scale: 1 };
          if (zCheck.isNoop) {
            if (atWide) continue;
            if (prevSeg && prevSeg.op.autoLean && !prevSeg.effIsWide) {
              const cooldown = op.pointPauseSec != null ? Number(op.pointPauseSec) : POINT_PAUSE_SEC;
              if (op.t0 - lastAutoAcceptedT < cooldown - 1e-6) continue;
              effIsWide = true;
              lastAutoAcceptedT = op.t0;
            } else {
              continue;
            }
          } else {
            if (prevSeg && prevSeg.op.autoLean && !prevSeg.effIsWide && prevSeg.poseTarget === candCam.target) {
              continue;
            }
            const cooldown = op.pointPauseSec != null ? Number(op.pointPauseSec) : POINT_PAUSE_SEC;
            if (op.t0 - lastAutoAcceptedT < cooldown - 1e-6) continue;
            lastAutoAcceptedT = op.t0;
          }
        }
      }

      const fromCam = (prevSeg || op.autoLean) ? poseAtStart : resolveCameraSpec(op.from, fromAnchors);
      const destCam = effIsWide ? wide : resolveCameraSpec(op.to, fromAnchors);
      prevSeg = {
        op,
        effIsWide,
        fromCam,
        poseTarget: effIsWide ? null : destCam.target,
      };
    }

    if (!prevSeg) return { cam: wide, zoomCam: null, camP: 0, brackets: 0, target: null };

    const fin = evalSeg(prevSeg, t, anchors);
    const activeTarget = prevSeg.effIsWide ? (fin.rawP < 1 ? prevSeg.fromCam.target : null) : fin.toCam.target;
    fin.pose.target = activeTarget;
    const zoomCam = prevSeg.effIsWide ? (fin.rawP < 1 ? prevSeg.fromCam : null) : fin.toCam;
    const camP = prevSeg.effIsWide ? (1 - fin.rawP) : fin.rawP;
    const brackets = prevSeg.op.brackets ? easeIo(fin.rawP) : 0;
    return { cam: fin.pose, zoomCam, camP, brackets, target: activeTarget };
  }

  function evalPartSemanticStates(stateOps, t, maxSceneIndex) {
    const out = {};
    for (let i = 0; i < stateOps.length; i++) {
      const op = stateOps[i];
      if (op.t > t + 1e-6) break;
      if (maxSceneIndex != null && op.sceneIndex != null && op.sceneIndex > maxSceneIndex) continue;
      out[op.partId] = { state: op.state, tag: op.tag || null, note: op.note || op.tag || null, t: op.t };
    }
    return out;
  }

  function evalThinkAt(thinkOps, t, maxSceneIndex) {
    const seg01 = (q, a, b) => clamp((q - a) / Math.max(1e-6, b - a), 0, 1);
    const easeBackQ = (p) => {
      const k = clamp(p, 0, 1);
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
    };
    const ops = maxSceneIndex != null
      ? thinkOps.filter((cand) => cand && (cand.sceneIndex == null || cand.sceneIndex <= maxSceneIndex))
      : thinkOps;
    let th = null;
    for (let i = 0; i < ops.length; i++) {
      const cand = ops[i];
      if (t >= cand.t0 && t < cand.t1) { th = cand; break; }
    }
    if (!th) {
      for (let i = 0; i < ops.length; i++) {
        const cand = ops[i];
        if (t >= cand.t0 && t <= cand.t1) { th = cand; break; }
      }
    }
    if (th) {
      const u = t - th.t0;
      const hold = Math.max(0.1, th.t1 - th.t0);
      const enterSec = Math.min(Q_ENTER_SEC, hold * 0.4);
      const exitSec = Math.min(Q_EXIT_SEC, hold * 0.4);
      const popScale = Math.min(1, enterSec / Q_ENTER_SEC);
      const dwellStart = Math.min(0.7, enterSec + Math.min(0.1, Math.max(0, hold - enterSec - exitSec) * 0.2));
      const dimInSec = Math.min(0.45, enterSec * 0.75);
      const enter = easeOut(seg01(u, 0, enterSec));
      const exit = easeIo(seg01(u, hold - exitSec, hold));
      const A = enter * (1 - exit);
      const dy = 18 * (1 - enter) - 10 * exit;
      const pop = 0.88 + 0.12 * easeBackQ(seg01(u, 0.12 * popScale, 0.62 * popScale));
      const dwell = seg01(u, dwellStart, hold - exitSec);
      const dimK = easeOut(seg01(u, 0, dimInSec)) * (1 - exit);
      const p = clamp(u / Math.max(1e-6, hold), 0, 1);
      return {
        active: true,
        t0: th.t0,
        t1: th.t1,
        u,
        hold,
        p,
        enter,
        exit,
        A,
        dy,
        pop,
        dwell,
        dimK,
        target: th.target || null,
        prompt: th.prompt,
        badgeC: th.badgeC || 'c3',
        op: th,
      };
    }
    return {
      active: false,
      t0: 0,
      t1: 0,
      u: 0,
      hold: 0,
      p: 0,
      enter: 0,
      exit: 0,
      A: 0,
      dy: 0,
      pop: 0.88,
      dwell: 0,
      dimK: 0,
      target: null,
      prompt: null,
      badgeC: 'c3',
      op: null,
    };
  }

  function findBeatAt(beats, t) {
    if (!beats.length) return null;
    for (let i = 0; i < beats.length; i++) {
      if (t < beats[i].end - 1e-6) return beats[i];
    }
    return beats[beats.length - 1];
  }

  function evalBeatTiming(timeline, tt, beat) {
    const beatDur = beat ? Math.max(1e-4, beat.end - beat.start) : Math.max(1e-4, timeline.dur);
    const beatT = beat ? clamp(tt - beat.start, 0, beatDur) : clamp(tt, 0, beatDur);
    const beatP = clamp(beatT / beatDur, 0, 1);
    const speechDur = beat ? Math.max(1e-4, beat.voiceEnd - beat.voiceStart) : beatDur;
    const speechP = beat ? clamp((tt - beat.voiceStart) / speechDur, 0, 1) : beatP;

    const clauses = (beat && Array.isArray(beat.clauses)) ? beat.clauses : [];
    let clauseIdx = -1;
    let clause = null;
    let clauseT = 0;
    let clauseDur = 0;
    let clauseP = 0;
    if (clauses.length && tt >= clauses[0].start - 1e-6) {
      const lastIdx = clauses.length - 1;
      if (tt >= clauses[lastIdx].end - 1e-6) {
        clauseIdx = lastIdx;
        clause = clauses[lastIdx];
        clauseDur = Math.max(1e-4, clause.end - clause.start);
        clauseT = clauseDur;
        clauseP = 1;
      } else {
        for (let ci = lastIdx; ci >= 0; ci--) {
          if (tt >= clauses[ci].start - 1e-6) {
            clauseIdx = ci;
            break;
          }
        }
        if (clauseIdx >= 0) {
          clause = clauses[clauseIdx];
          clauseDur = Math.max(1e-4, clause.end - clause.start);
          clauseT = clamp(tt - clause.start, 0, clauseDur);
          clauseP = clamp(clauseT / clauseDur, 0, 1);
        }
      }
    }

    const sub = (a, b, ease) => mapSub(beatP, a, b, ease);
    const subSpeech = (a, b, ease) => mapSub(speechP, a, b, ease);

    return {
      beatT,
      beatDur,
      beatP,
      speechDur,
      speechP,
      clause,
      clauseIdx,
      clauseT,
      clauseDur,
      clauseP,
      sub,
      subSpeech,
    };
  }

  function isDescendant(id, targets) {
    if (!targets || !targets.length) return false;
    return targets.some((t) => id === t || id.startsWith(t + '.'));
  }

  function isAncestor(id, targets) {
    if (!targets || !targets.length) return false;
    return targets.some((t) => t.startsWith(id + '.'));
  }

  function evaluateFrame(timeline, t, assets, dark, numbers, evalOpts) {
    const srcTl = timeline.fullTimeline || timeline;
    const mapped = mapLocalToGlobalTime(timeline, t);
    const tt = mapped.globalT;
    const maxSceneIndex = mapped.maxSceneIndex;
    const beat = findBeatForMapped(srcTl.beats, tt, mapped);
    const timing = evalBeatTiming(srcTl, tt, beat);
    const attNow = evalAttentionAt(srcTl.focusOps, tt, dark, maxSceneIndex);
    const attMemo = new Map();
    const cachedAttAt = (qT) => {
      const cq = clamp(Number(qT) || 0, 0, srcTl.dur);
      const k = Math.round(cq * 10000);
      if (attMemo.has(k)) return attMemo.get(k);
      const val = evalAttentionAt(srcTl.focusOps, cq, dark, maxSceneIndex);
      attMemo.set(k, val);
      return val;
    };
    const beatSceneId = mapped.sceneId || (beat && beat.sceneId) || (srcTl.sceneRanges && srcTl.sceneRanges[0] && srcTl.sceneRanges[0].id) || '_default';
    const sceneRanks = (srcTl.focusRanksByScene && srcTl.focusRanksByScene[beatSceneId]) || {};
    const semStates = evalPartSemanticStates(srcTl.stateOps, tt, maxSceneIndex);
    const thinkInfo = evalThinkAt(srcTl.thinkOps, tt, maxSceneIndex);

    const partIds = assets.order.slice();
    for (const id of Object.keys(srcTl.partOps)) {
      if (!partIds.includes(id)) partIds.push(id);
    }

    const visByPart = {};
    for (const id of partIds) {
      const def = assets.parts[id];
      const defObj = isPlainObj(def) ? def : {};
      const ops = srcTl.partOps[id] || [];
      const initVis = Boolean(defObj.initiallyVisible) || (ops.length === 0 && Boolean(def));
      visByPart[id] = evalPartVisibility(id, ops, tt, assets.anchors, initVis, maxSceneIndex);
    }

    let outgoingPartId = null;
    for (let i = srcTl.cameraOps.length - 1; i >= 0; i--) {
      const op = srcTl.cameraOps[i];
      if (maxSceneIndex != null && op.sceneIndex != null && op.sceneIndex > maxSceneIndex) continue;
      if (op.t0 > tt + 1e-6) continue;
      if (tt < op.t1 && op.from) {
        outgoingPartId = parseFocusTarget(op.from.target || op.from.to).partId;
      }
      break;
    }

    const baseMeasured = {};
    const addMeasuredMap = (src) => {
      if (!isPlainObj(src)) return;
      for (const [k, b] of Object.entries(src)) {
        if (k.indexOf(':') > 0) mergeKeyBox(baseMeasured, k, toRectBox(b));
      }
    };
    addMeasuredMap(assets.measuredKeyBoxes);
    addMeasuredMap(evalOpts && evalOpts.measuredKeyBoxes);

    const neededScopedParts = new Set();
    const noteNeededKey = (rawK) => {
      if (typeof rawK !== 'string') return;
      const k = rawK.trim();
      const col = k.indexOf(':');
      if (col > 0 && !assets.anchors[k] && !baseMeasured[k]) {
        neededScopedParts.add(k.slice(0, col));
      }
    };
    for (const op of srcTl.cameraOps || []) {
      if (maxSceneIndex != null && op.sceneIndex != null && op.sceneIndex > maxSceneIndex) continue;
      if (op.t0 > tt + 1e-6) break;
      if (op.to) noteNeededKey(op.to.target || op.to.to);
      if (op.from) noteNeededKey(op.from.target || op.from.to);
    }
    for (const op of srcTl.provenanceOps || []) {
      if (maxSceneIndex != null && op.sceneIndex != null && op.sceneIndex > maxSceneIndex) continue;
      if (tt >= op.t0 - 1e-6 && tt <= op.t1 + 1e-6) {
        noteNeededKey(op.from);
        noteNeededKey(op.to);
      }
    }
    if (neededScopedParts.size > 0) {
      const measBaseCtx = {
        t: tt,
        beat,
        beatT: timing.beatT,
        beatDur: timing.beatDur,
        beatP: timing.beatP,
        speechP: timing.speechP,
        clause: timing.clause,
        clauseIdx: timing.clauseIdx,
        clauseT: timing.clauseT,
        clauseDur: timing.clauseDur,
        clauseP: timing.clauseP,
        sub: timing.sub,
        subSpeech: timing.subSpeech,
        motion: Ink.motion,
        pal: (evalOpts && evalOpts.pal) || { dark: Boolean(dark) },
        dark: Boolean(dark),
        numbers,
        knobs: (evalOpts && evalOpts.knobs) || null,
        assets,
        interpolate: (v) => interpolateValue(v, numbers),
      };
      for (const pid of neededScopedParts) {
        const def = assets.parts && assets.parts[pid];
        if (!def) continue;
        const rawBox = assets.anchors[pid] || null;
        const visP = visByPart[pid];
        const entP = visP ? visP.enteredAt : null;
        const retP = visP ? visP.nextRetireAt : null;
        const ageP = entP != null ? Math.max(0, tt - entP) : 0;
        let progP = 0;
        if (entP != null) {
          const wEnd = retP != null ? retP : (beat ? beat.voiceEnd : srcTl.dur);
          const spP = wEnd - entP;
          progP = spP > 1e-4 ? clamp((tt - entP) / spP, 0, 1) : timing.beatP;
        }
        const stubPState = {
          id: pid,
          t: tt,
          visible: visP ? visP.visible : true,
          age: ageP,
          prog: progP,
          enterP: visP ? visP.enterP : 1,
          dx: 0,
          dy: 0,
          beatT: timing.beatT,
          beatDur: timing.beatDur,
          beatP: timing.beatP,
          clauseIdx: timing.clauseIdx,
          clauseP: timing.clauseP,
          live: 0,
          dim: 1,
          spotlightActive: false,
          releasing: false,
          hasSubFocus: false,
          focusWeights: {},
          focusKeys: [],
          focusRanks: sceneRanks,
          box: rawBox,
          anchorBox: rawBox,
        };
        const measured = measurePartKeyBoxes(pid, def, stubPState, measBaseCtx, measBaseCtx.pal);
        for (const [k, b] of Object.entries(measured)) {
          if (!assets.anchors[k] && !baseMeasured[k]) mergeKeyBox(baseMeasured, k, b);
        }
      }
    }

    const mergedAnchors = Object.assign({}, baseMeasured, assets.anchors);
    const camAnchors = { ...mergedAnchors };
    const outgoingAnchors = {};
    const keyBoxes = {};
    for (const [key, anchor] of Object.entries(mergedAnchors)) {
      const colonIdx = key.indexOf(':');
      const partId = !visByPart[key] && colonIdx > 0 ? key.slice(0, colonIdx) : key;
      const vis = visByPart[partId];
      const b = toRectBox(anchor);
      if (colonIdx > 0 && b && b.w > 0 && b.h > 0 && (!vis || !vis.retired)) {
        keyBoxes[key] = { x: b.x + (vis ? vis.dx : 0), y: b.y + (vis ? vis.dy : 0), w: b.w, h: b.h };
      }
      if (!vis || (vis.retired && partId !== outgoingPartId)) continue;
      const { centerDx, centerDy } = vis;
      if (Math.abs(centerDx) <= 0.01 && Math.abs(centerDy) <= 0.01) continue;
      if (!b || b.w <= 0 || b.h <= 0) continue;
      const shifted = { x: b.x + centerDx, y: b.y + centerDy, w: b.w, h: b.h };
      if (vis.retired) outgoingAnchors[key] = shifted;
      else camAnchors[key] = shifted;
    }

    const fromAnchors = visByPart[outgoingPartId]?.retired ? { ...camAnchors, ...outgoingAnchors } : camAnchors;
    const camInfo = evalCameraAt(srcTl.cameraOps, tt, camAnchors, fromAnchors, maxSceneIndex);
    const camTargetPartId = camInfo.target ? parseFocusTarget(camInfo.target).partId : null;
    const camExemptTargets = [camInfo.target, camTargetPartId].filter(Boolean);

    const partStates = {};
    for (const id of partIds) {
      const def = assets.parts[id];
      const defObj = isPlainObj(def) ? def : {};
      const vis = visByPart[id];
      const enteredAt = vis.enteredAt;
      const nextRetireAt = vis.nextRetireAt;

      // W1 Section 1: Cut Clock & Attention Hold for a part with a pending retire at R
      let att = attNow;
      let holdT = null;
      let heldBeat = null;
      let partTiming = timing;
      if (nextRetireAt != null) {
        const rBeat = findBeatAt(srcTl.beats, nextRetireAt);
        const cl0 = (rBeat && Array.isArray(rBeat.clauses) && rBeat.clauses.length)
          ? rBeat.clauses[0].start
          : (rBeat ? rBeat.voiceStart : nextRetireAt);
        const enteredBeforeRBeat = enteredAt != null && rBeat && enteredAt < rBeat.start - 1e-6;
        const isCutAtClause0 = rBeat && nextRetireAt <= cl0 + 0.05;
        const candHoldT = (enteredBeforeRBeat && isCutAtClause0)
          ? Math.max(0, rBeat.start - 0.001)
          : nextRetireAt;
        if (tt >= candHoldT - 1e-6) {
          holdT = candHoldT;
          heldBeat = findBeatAt(srcTl.beats, holdT);
          partTiming = evalBeatTiming(srcTl, holdT, heldBeat);
          att = cachedAttAt(holdT);
        }
      }
      const partSceneId = (heldBeat && heldBeat.sceneId) || beatSceneId;
      const partSceneRanks = (srcTl.focusRanksByScene && srcTl.focusRanksByScene[partSceneId]) || sceneRanks;

      const age = enteredAt != null ? Math.max(0, tt - enteredAt) : 0;
      let prog = 0;
      if (enteredAt != null) {
        const winEnd = nextRetireAt != null ? nextRetireAt : (beat ? beat.voiceEnd : srcTl.dur);
        const span = winEnd - enteredAt;
        prog = span > 1e-4 ? clamp((tt - enteredAt) / span, 0, 1) : partTiming.beatP;
      }
      const sem = semStates[id] || null;
      const semState = sem ? sem.state : null;
      const isLandmark = Boolean(defObj.landmark) || srcTl.landmarks.has(id);

      let live = 0;
      let hasLiveChild = false;
      let focusDim = 1;
      const partSubWeights = att.subWeightsByPart ? att.subWeightsByPart[id] : null;
      const hasTagsActive = Boolean(att.tagWeights && Object.keys(att.tagWeights).length > 0);
      const focusWeights = Object.assign({}, att.tagWeights || {}, partSubWeights || {});
      const focusKeys = Object.keys(focusWeights).filter((k) => focusWeights[k] > 0.002);
      let subMaxLive = 0;
      for (const k of focusKeys) {
        if (focusWeights[k] > subMaxLive) subMaxLive = focusWeights[k];
      }
      const hasPartSub = Boolean(partSubWeights && Object.keys(partSubWeights).length > 0);

      if (att.liveByPart) {
        if (att.liveByPart.has(id)) {
          live = att.liveByPart.get(id);
        } else {
          for (const [fId, fVal] of att.liveByPart.entries()) {
            if (id.startsWith(fId + '.')) live = Math.max(live, fVal);
            else if (fId.startsWith(id + '.')) hasLiveChild = true;
          }
        }
      }

      const wholeFocused = live > 0.002 && !hasPartSub;
      const hasSubFocus = Boolean(att.spotlightActive && !wholeFocused && !isLandmark && !vis.docked && (hasPartSub || hasTagsActive));

      if (att.spotlightActive && !hasSubFocus) {
        const activeBaseIds = att.activeFocusIds.map((ft) => parseFocusTarget(ft).partId).filter(Boolean);
        if (!hasLiveChild && !isLandmark && !vis.docked && !isAncestor(id, activeBaseIds)) {
          focusDim = (att.releasing && live > 0.002) ? 1 : mix(att.dimOthers, 1, clamp(live, 0, 1));
        }
      }
      if (hasSubFocus) {
        live = Math.max(live, subMaxLive);
      }

      if (semState === 'chosen') {
        live = Math.max(live, 1);
        focusDim = 1;
      }

      let stateName = semState || (vis.retired ? 'retired' : vis.docked ? 'docked' : (live > 0.002 || hasSubFocus) ? 'live' : focusDim < 0.99 ? 'context' : 'settled');
      let stateAlpha = 1;
      if (semState === 'unknown') {
        stateAlpha = dark ? 0.50 : 0.45;
      } else if (semState === 'rejected') {
        // R3 Margin bracket: rejected items step back to 0.5, force live: 0, keep own hue.
        stateAlpha = 0.5;
        live = 0;
        hasLiveChild = false;
      }

      const rawBox = assets.anchors[id] || null;
      const evalBox = camAnchors[id] || rawBox;
      let offAlpha = 1;
      if (vis.visible && evalBox && camInfo.zoomCam && camInfo.zoomCam.active && !isLandmark && id !== camInfo.target && id !== camTargetPartId && !isDescendant(id, camExemptTargets)) {
        if (Ink.cue && typeof Ink.cue.offFrameAlpha === 'function') {
          offAlpha = Ink.cue.offFrameAlpha(evalBox, camInfo.zoomCam, camInfo.camP, { landmark: isLandmark });
        }
      }

      const thinkDim = thinkInfo.active ? (1 - (1 - thinkInfo.op.dim) * thinkInfo.dimK) : 1;
      const isSemDim = semState === 'rejected' || semState === 'unknown';
      const baseA = vis.visible
        ? clamp(vis.a * (isSemDim ? stateAlpha : 1) * offAlpha * (live > 0 ? 1 : thinkDim), 0, 1)
        : 0;
      const effA = vis.visible
        ? clamp(baseA * (isSemDim ? 1 : focusDim), 0, 1)
        : 0;

      const dockBox = vis.docked ? defaultDockBox(vis.dockCfg && vis.dockCfg.corner, vis.dockCfg) : null;

      const rawRejectNote = (sem && (sem.note != null ? sem.note : sem.tag))
        || (defObj.rejectNote != null ? defObj.rejectNote : defObj.rejectTag)
        || null;
      const rejectNote = rawRejectNote != null ? interpolateString(String(rawRejectNote), numbers) : null;
      const rejectProgress = sem ? clamp((tt - sem.t) / 0.5, 0, 1) : 1;

      partStates[id] = {
        id,
        t: tt,
        age,
        prog,
        enteredAt,
        nextRetireAt,
        beatT: partTiming.beatT,
        beatDur: partTiming.beatDur,
        beatP: partTiming.beatP,
        speechP: partTiming.speechP,
        clause: partTiming.clause,
        clauseIdx: partTiming.clauseIdx,
        clauseT: partTiming.clauseT,
        clauseDur: partTiming.clauseDur,
        clauseP: partTiming.clauseP,
        sub: partTiming.sub,
        subSpeech: partTiming.subSpeech,
        beat: heldBeat || beat,
        _held: Boolean(holdT != null),
        _holdT: holdT,
        _heldClock: holdT != null
          ? {
              beatT: partTiming.beatT,
              beatDur: partTiming.beatDur,
              beatP: partTiming.beatP,
              speechP: partTiming.speechP,
              clause: partTiming.clause,
              clauseIdx: partTiming.clauseIdx,
              clauseT: partTiming.clauseT,
              clauseDur: partTiming.clauseDur,
              clauseP: partTiming.clauseP,
              sub: partTiming.sub,
              subSpeech: partTiming.subSpeech,
              beat: heldBeat,
            }
          : null,
        visible: vis.visible && effA > 0.002,
        retired: vis.retired,
        docked: vis.docked,
        dockBox,
        dockCfg: vis.dockCfg,
        a: effA,
        effA,
        baseA,
        rawA: vis.a,
        dim: focusDim,
        live: semState === 'rejected' ? 0 : clamp(live, 0, 1),
        hasLiveChild,
        dx: vis.dx,
        dy: vis.dy,
        centered: Boolean(vis.centered),
        enterP: vis.enterP,
        retireP: vis.retireP,
        offFrameA: offAlpha,
        state: stateName,
        unknown: semState === 'unknown',
        rejected: semState === 'rejected',
        rejectNote,
        rejectTag: rejectNote,
        rejectP: rejectProgress,
        rejectedP: rejectProgress,
        chosen: semState === 'chosen',
        glowClass: att.glowClass || defObj.glowClass || null,
        glowTok: semState === 'chosen' ? 'c3' : (defObj.glowTok || att.glowTok || 'c3'),
        box: rawBox,
        anchorBox: rawBox,
        landmark: isLandmark,
        spotlightActive: Boolean(att.spotlightActive),
        releasing: Boolean(att.releasing),
        spotDim: att.spotDim,
        hasSubFocus: semState === 'rejected' ? false : hasSubFocus,
        focusWeights,
        focusKeys,
        focusRank: partSceneRanks[id] != null ? partSceneRanks[id] : (partSceneRanks['@' + id] != null ? partSceneRanks['@' + id] : null),
        focusRanks: partSceneRanks,
        dimFloor: att.dimOthers,
      };
    }

    // Active anchor box for mobile Expand figure centering
    let activeAnchorBox = null;
    if (attNow.activeFocusIds.length) {
      activeAnchorBox = boxUnion(attNow.activeFocusIds.map((fid) => {
        if (camAnchors[fid]) return toRectBox(camAnchors[fid]);
        const base = parseFocusTarget(fid).partId;
        return base ? toRectBox(camAnchors[base]) : null;
      }).filter(Boolean));
    }
    if (!activeAnchorBox && camInfo.target && camAnchors[camInfo.target]) {
      activeAnchorBox = toRectBox(camAnchors[camInfo.target]);
    }
    if (!activeAnchorBox && beat && beat.beat && Array.isArray(beat.beat.shows) && beat.beat.shows.length) {
      const shTargets = beat.beat.shows.map((s) => s && toRectBox(camAnchors[s.target])).filter(Boolean);
      activeAnchorBox = boxUnion(shTargets);
    }
    if (!activeAnchorBox) {
      const visBoxes = partIds
        .map((id) => (partStates[id] && partStates[id].visible ? toRectBox(partStates[id].dockBox || camAnchors[id] || partStates[id].box) : null))
        .filter(Boolean);
      activeAnchorBox = boxUnion(visBoxes);
    }
    if (!activeAnchorBox) {
      activeAnchorBox = { x: SAFE.x0, y: SAFE.y0, w: SAFE.x1 - SAFE.x0, h: SAFE.y1 - SAFE.y0 };
    }

    // Active Ink.cue overlay plans at time tt
    const activeCuePlans = [];
    for (const cp of srcTl.cuePlans) {
      if (maxSceneIndex != null && cp.sceneIndex != null && cp.sceneIndex > maxSceneIndex) continue;
      if (tt >= cp.t0 - 1e-4 && tt <= cp.t1 + 1e-4) {
        activeCuePlans.push({ plan: cp.plan, localT: tt - cp.t0 });
      }
    }

    const activeCutaway = (srcTl.cutawayOps || []).find((op) => (
      (maxSceneIndex == null || op.sceneIndex == null || op.sceneIndex <= maxSceneIndex)
      && tt >= op.t0 - 1e-4 && tt <= op.t1 + 1e-4
    )) || null;
    const activeContrast = (srcTl.contrastOps || []).find((op) => (
      (maxSceneIndex == null || op.sceneIndex == null || op.sceneIndex <= maxSceneIndex)
      && tt >= op.t0 - 1e-4 && tt <= op.t1 + 1e-4
    )) || null;
    const activeSplit = (srcTl.splitOps || []).find((op) => (
      (maxSceneIndex == null || op.sceneIndex == null || op.sceneIndex <= maxSceneIndex)
      && tt >= op.t0 - 1e-4 && tt <= op.t1 + 1e-4
    )) || null;

    const lookupAnchorBox = (key, anchorMap) => {
      if (!key || !anchorMap) return null;
      const k = String(key).trim();
      if (anchorMap[k]) return toRectBox(anchorMap[k]);
      const col = k.indexOf(':');
      if (col > 0) {
        const pid = k.slice(0, col);
        if (anchorMap[pid]) return toRectBox(anchorMap[pid]);
      }
      return null;
    };
    const activeProvenance = [];
    for (const op of srcTl.provenanceOps || []) {
      if (maxSceneIndex != null && op.sceneIndex != null && op.sceneIndex > maxSceneIndex) continue;
      if (tt < op.t0 - 1e-6 || tt > op.t1 + 1e-6) continue;
      const fromBox = lookupAnchorBox(op.from, camAnchors);
      const toBox = lookupAnchorBox(op.to, camAnchors);
      if (!fromBox || !toBox || !(fromBox.w > 0 && fromBox.h > 0) || !(toBox.w > 0 && toBox.h > 0)) continue;
      const span = Math.max(1e-4, op.t1 - op.t0);
      const rawP = clamp((tt - op.t0) / span, 0, 1);
      const p = smootherstep01(rawP);
      const fx = fromBox.x + fromBox.w * 0.5;
      const fy = fromBox.y + fromBox.h * 0.5;
      const tx = toBox.x + toBox.w * 0.5;
      const ty = toBox.y + toBox.h * 0.5;
      const dist = Math.hypot(tx - fx, ty - fy);
      const arcLift = op.arcLift != null ? Number(op.arcLift) : Math.min(120, Math.max(40, dist * 0.22));
      const x = mix(fx, tx, p);
      const y = mix(fy, ty, p) - arcLift * Math.sin(Math.PI * p);
      const fadeIn = rawP < 0.12 ? smootherstep01(rawP / 0.12) : 1;
      const fadeOut = rawP > 0.80 ? (1 - smootherstep01((rawP - 0.80) / 0.20)) : 1;
      const a = clamp(fadeIn * fadeOut, 0, 1);
      const text = interpolateString(op.text, numbers);
      const isMath = Boolean(
        op.explicitTex
        || (Ink.isWholeMathExpression ? Ink.isWholeMathExpression(text) : (op.isMath || (Ink.looksLikeLatex && Ink.looksLikeLatex(text))))
      );
      activeProvenance.push({
        from: op.from,
        to: op.to,
        text,
        isMath,
        c: op.c || 'c3',
        size: op.size || 46,
        t0: op.t0,
        t1: op.t1,
        rawP: roundSec(rawP),
        p: roundSec(p),
        x: roundSec(x),
        y: roundSec(y),
        fromPt: [roundSec(fx), roundSec(fy)],
        toPt: [roundSec(tx), roundSec(ty)],
        arcLift: roundSec(arcLift),
        a: roundSec(a),
        live: a > 0.02 ? 1 : 0,
      });
    }

    return {
      t: tt,
      globalT: tt,
      localT: mapped.localT,
      sceneRange: timeline.sceneRange || null,
      beat,
      beatT: timing.beatT,
      beatDur: timing.beatDur,
      beatP: timing.beatP,
      speechDur: timing.speechDur,
      speechP: timing.speechP,
      clause: timing.clause,
      clauseIdx: timing.clauseIdx,
      clauseT: timing.clauseT,
      clauseDur: timing.clauseDur,
      clauseP: timing.clauseP,
      sub: timing.sub,
      subSpeech: timing.subSpeech,
      cam: camInfo.cam,
      zoomCam: camInfo.zoomCam,
      camP: camInfo.camP,
      camTarget: camInfo.target,
      macroBrackets: camInfo.brackets,
      orderedPartIds: partIds,
      partStates,
      think: thinkInfo,
      spotlightActive: Boolean(attNow.spotlightActive),
      releasing: Boolean(attNow.releasing),
      hasSubTargets: Boolean(attNow.hasSubTargets),
      tagWeights: attNow.tagWeights || {},
      focusWeights: attNow.focusWeights || {},
      dimOthers: attNow.dimOthers,
      activeFocusIds: attNow.activeFocusIds,
      twins: Array.isArray(attNow.twins) ? attNow.twins.slice() : [],
      hasTwins: Boolean(attNow.hasTwins),
      allKnown: Boolean(attNow.allKnown),
      sceneId: (beat && beat.sceneId) || attNow.sceneId || null,
      focusRanks: sceneRanks,
      activeAnchorBox,
      camAnchors,
      shiftedAnchors: camAnchors,
      keyBoxes,
      activeProvenance,
      activeCuePlans,
      spotDim: attNow.spotDim,
      cutaway: activeCutaway ? { active: true, to: activeCutaway.to, saved: activeCutaway.saved } : { active: false, to: [], saved: [] },
      contrast: activeContrast ? { active: true, parts: activeContrast.parts, left: activeContrast.left, right: activeContrast.right } : { active: false, parts: [], left: null, right: null },
      split: activeSplit ? { active: true, parts: activeSplit.parts, left: activeSplit.left, right: activeSplit.right, ratio: activeSplit.ratio, gutter: activeSplit.gutter, slots: activeSplit.slots } : { active: false, parts: [], left: null, right: null, slots: null },
    };
  }

  // ---------- 6-Layer Strict Renderer ----------
  function drawMacroBrackets(S, p) {
    if (!(p > 0.01) || !S || typeof S.path !== 'function') return;
    const k = 44;
    const x0 = SAFE.x0;
    const y0 = SAFE.y0;
    const x1 = SAFE.x1;
    const y1 = SAFE.y1;
    S.g({ dim: false, reg: true, a: clamp(p, 0, 1) }, () => {
      S.path([[x0 + k, y0], [x0, y0], [x0, y0 + k]], { c: 'c3', w: 6, wobble: 0, reg: true });
      S.path([[x1 - k, y0], [x1, y0], [x1, y0 + k]], { c: 'c3', w: 6, wobble: 0, reg: true });
      S.path([[x0 + k, y1], [x0, y1], [x0, y1 - k]], { c: 'c3', w: 6, wobble: 0, reg: true });
      S.path([[x1 - k, y1], [x1, y1], [x1, y1 - k]], { c: 'c3', w: 6, wobble: 0, reg: true });
    });
  }

  function drawDockChipDefault(S, dockBox, pState, defObj, numbers) {
    const labelStr = interpolateString(String((pState.dockCfg && pState.dockCfg.label) || defObj.dockLabel || pState.id), numbers);
    const valStr = interpolateString(String((pState.dockCfg && pState.dockCfg.value) || defObj.dockValue || ''), numbers);
    const tok = (pState.dockCfg && pState.dockCfg.c) || defObj.c || 'c1';
    S.g({ dim: false, a: pState.baseA != null ? pState.baseA : pState.effA }, () => {
      if (typeof S.plotBox === 'function') {
        S.plotBox(dockBox.x, dockBox.y, dockBox.w, dockBox.h, { seed: 91, edges: false });
      } else {
        S.rect(dockBox.x, dockBox.y, dockBox.w, dockBox.h, { c: 'ink', fc: 'paper2', fill: 'crayon', wash: true, pen: '4b', w: 3, r: 10 });
      }
      if (valStr && typeof S.label === 'function') {
        S.label(dockBox.x + dockBox.w * 0.5, dockBox.y + dockBox.h * 0.44, valStr, {
          size: 46, c: tok, font: 'tabular', preserveCase: true, anchor: 'middle',
        });
        if (labelStr) {
          S.label(dockBox.x + dockBox.w * 0.5, dockBox.y + dockBox.h * 0.80, labelStr, {
            size: 38, c: 'mathInk', font: 'labelVideo', preserveCase: true, anchor: 'middle',
          });
        }
      } else if (labelStr && typeof S.label === 'function') {
        S.label(dockBox.x + dockBox.w * 0.5, dockBox.y + dockBox.h * 0.5, labelStr, {
          size: 44, c: tok, font: 'labelVideo', preserveCase: true, anchor: 'middle',
        });
      }
    });
  }

  function renderFrame(S, t, timeline, assetsModule, opts, stateRef, onFrame) {
    const o = opts || {};
    const dark = Boolean(S && S.pal && S.pal.dark);
    const numbers = stateRef ? stateRef.numbers : o.numbers;
    const knobs = stateRef ? stateRef.knobs : o.knobs;
    const srcTl = timeline.fullTimeline || timeline;
    const mapped = mapLocalToGlobalTime(timeline, t);
    const tt = mapped.globalT;
    const maxSceneIndex = mapped.maxSceneIndex;
    const curBeat = findBeatForMapped(srcTl.beats, tt, mapped);
    const preTiming = evalBeatTiming(srcTl, tt, curBeat);
    const sceneId = mapped.sceneId || (curBeat && curBeat.sceneId) || o.sceneId || null;

    const assets = resolveAssets(assetsModule, sceneId, {
      S,
      t: tt,
      pal: S && S.pal,
      dark,
      numbers,
      knobs,
      beat: curBeat,
      beatT: preTiming.beatT,
      beatDur: preTiming.beatDur,
      beatP: preTiming.beatP,
      speechP: preTiming.speechP,
      clause: preTiming.clause,
      clauseIdx: preTiming.clauseIdx,
      clauseT: preTiming.clauseT,
      clauseDur: preTiming.clauseDur,
      clauseP: preTiming.clauseP,
      sub: preTiming.sub,
      subSpeech: preTiming.subSpeech,
      motion: Ink.motion,
    });

    const localState = stateRef || { numbers, knobs };
    const tKey = `${sceneId || ''}:${roundSec(tt)}`;
    const knobsSig = knobs ? JSON.stringify(knobs) : '';
    if (!(localState._rawMeasuredKeyBoxesByT instanceof Map)) localState._rawMeasuredKeyBoxesByT = new Map();
    if (localState._measuredNumsRef !== numbers || localState._measuredKnobsSig !== knobsSig) {
      localState._rawMeasuredKeyBoxesByT.clear();
      localState._rawMeasuredKeyBoxes = {};
      localState._measuredAtT = null;
      localState._measuredNumsRef = numbers;
      localState._measuredKnobsSig = knobsSig;
    }
    if (!localState._rawMeasuredKeyBoxes) localState._rawMeasuredKeyBoxes = {};
    if (!localState.measuredKeyBoxes) localState.measuredKeyBoxes = {};
    const cachedAtT = localState._measuredAtT === tKey
      ? localState._rawMeasuredKeyBoxes
      : (localState._rawMeasuredKeyBoxesByT.get(tKey) || null);

    const frame = evaluateFrame(timeline, t, assets, dark, numbers, {
      measuredKeyBoxes: cachedAtT,
      pal: S && S.pal,
      knobs,
    });
    const ctx = {
      S,
      t: frame.t,
      beatT: frame.beatT,
      beatDur: frame.beatDur,
      beatP: frame.beatP,
      speechP: frame.speechP,
      clause: frame.clause,
      clauseIdx: frame.clauseIdx,
      clauseT: frame.clauseT,
      clauseDur: frame.clauseDur,
      clauseP: frame.clauseP,
      sub: frame.sub,
      subSpeech: frame.subSpeech,
      motion: Ink.motion,
      pal: S && S.pal,
      dark,
      numbers,
      knobs,
      beat: frame.beat,
      frame,
      assets,
      interpolate: (v) => interpolateValue(v, numbers),
    };

    if (typeof S.focus === 'function') {
      const fCfg = {
        style: 'neon',
        dim: frame.spotlightActive ? clamp(frame.dimOthers, 0, 1) : focusDimFor(dark),
        spotActive: Boolean(frame.spotlightActive && (frame.hasSubTargets || Object.keys(frame.tagWeights || {}).length > 0)),
        spotAny: Boolean(frame.spotlightActive),
        releasing: Boolean(frame.releasing),
        weights: frame.tagWeights || {},
        t: tt,
        ranks: frame.focusRanks || {},
      };
      if (o.duotone !== undefined) fCfg.duotone = o.duotone;
      S.focus(fCfg);
    }

    const withCam = (Ink.cue && typeof Ink.cue.withCamera === 'function')
      ? Ink.cue.withCamera
      : ((stageS, _cam, fn) => fn(stageS));

    const visibleParts = [];
    for (const id of frame.orderedPartIds) {
      const pState = frame.partStates[id];
      const def = assets.parts[id];
      if (!pState || !pState.visible || !def) continue;
      visibleParts.push({ id, pState, def, defObj: isPlainObj(def) ? def : {} });
    }

    const bindFocusHelpers = (pState) => makeFocusHelpers(pState, frame.focusRanks, frame.spotDim, dark);

    const frameCapturedRaw = Object.create(null);
    const onCapturedKeyBox = (pState, key, rawBox) => {
      if (!key || !rawBox) return;
      mergeKeyBox(frameCapturedRaw, key, rawBox);
      if (frame.keyBoxes && !(assets && assets.anchors && assets.anchors[key])) {
        const curRaw = frameCapturedRaw[key];
        if (curRaw) {
          frame.keyBoxes[key] = {
            x: curRaw.x + (pState.dx || 0),
            y: curRaw.y + (pState.dy || 0),
            w: curRaw.w,
            h: curRaw.h,
          };
        }
      }
    };

    const withPartTransform = (pState, fn, extraOpts) => {
      const helpers = bindFocusHelpers(pState);
      pState.spot = helpers.spot;
      pState.mathSpot = helpers.mathSpot;
      pState.isFocused = helpers.isFocused;
      pState.alpha = helpers.alpha;
      pState.subLive = helpers.live;
      pState.subDim = helpers.dim;
      pState.dimFactor = helpers.dimFactor;
      const capS = (extraOpts && extraOpts.captureKeys)
        ? makeKeyCaptureStage(S, pState.id, frame.cam, pState, (key, rawBox) => onCapturedKeyBox(pState, key, rawBox))
        : S;
      const partCtx = { ...ctx, ...(pState._heldClock || {}), ...helpers, S: capS };
      const prevCtx = S ? S._partFocusCtx : null;
      if (S) S._partFocusCtx = helpers;
      try {
        if (typeof S.g === 'function') {
          const isExemptPart = Boolean(pState.landmark || pState.docked);
          const useSubDim = Boolean(pState.hasSubFocus && !pState.landmark && !pState.docked);
          const partDim = (isExemptPart || useSubDim || pState.rejected || pState.unknown) ? 1 : clamp(pState.dim, 0, 1);
          const drawState = Object.assign({}, pState, { a: 1, effA: 1, partEffA: pState.effA });
          const gOpts = {
            dim: isExemptPart ? false : (useSubDim ? true : undefined),
            dimMultiplier: (!isExemptPart && !useSubDim) ? partDim : undefined,
            live: useSubDim ? 0 : undefined,
            spotDimmed: Boolean(partDim < 0.99 || pState.unknown),
            _partRejected: Boolean(pState.rejected),
            _focusGroup: useSubDim ? undefined : pState.id,
            _focusRank: helpers.focusRank,
            _partTag: pState.id,
            a: pState.baseA,
            x: pState.dx || 0,
            y: pState.dy || 0,
          };
          if (pState._held) {
            gOpts._partDimFloor = pState.dimFloor != null ? pState.dimFloor : focusDimFor(dark);
            gOpts._partSpotActive = Boolean(pState.spotlightActive);
            gOpts._partReleasing = Boolean(pState.releasing);
          }
          if (extraOpts && typeof extraOpts._onBox === 'function') {
            gOpts._onBox = extraOpts._onBox;
          }
          S.g(gOpts, () => fn(partCtx, drawState, capS));
        } else {
          fn(partCtx, pState, capS);
        }
      } finally {
        if (S) S._partFocusCtx = prevCtx;
      }
    };

    withCam(S, frame.cam, () => {
      const capturedRejectBoxes = Object.create(null);
      const mergeRejectBox = (pid, box) => {
        if (!box || !(box.w > 0) || !(box.h > 0)) return;
        const cur = capturedRejectBoxes[pid];
        if (!cur) {
          capturedRejectBoxes[pid] = { x: box.x, y: box.y, w: box.w, h: box.h };
          return;
        }
        const x0 = Math.min(cur.x, box.x);
        const y0 = Math.min(cur.y, box.y);
        const x1 = Math.max(cur.x + cur.w, box.x + box.w);
        const y1 = Math.max(cur.y + cur.h, box.y + box.h);
        capturedRejectBoxes[pid] = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      };
      // Layer 1: base (plot stocks & background plates)
      for (const { pState, defObj } of visibleParts) {
        if (pState.docked) continue;
        if (defObj.plotBox || (defObj.layers && typeof defObj.layers.base === 'function')) {
          withPartTransform(pState, (partCtx, drawState, capS) => {
            if (defObj.plotBox && typeof capS.plotBox === 'function') {
              const pb = defObj.plotBox;
              capS.plotBox(pb.x, pb.y, pb.w, pb.h, Object.assign({ a: pb.a != null ? pb.a : 1 }, pb, { live: 0, edges: false }));
            }
            if (defObj.layers && typeof defObj.layers.base === 'function') {
              defObj.layers.base(capS, drawState, partCtx);
            }
          }, { captureKeys: true });
        }
      }

      // Layer 2: glow (V5 focusMark behind ladders; explicit glowD/glowPts ONLY, never container pState.box)
      for (const { pState, defObj } of visibleParts) {
        if (pState.docked) continue;
        const hasLayerGlow = defObj.layers && typeof defObj.layers.glow === 'function';
        const isTextOrFocusNum = Boolean(defObj.focusNum || defObj.label || defObj.tag || defObj.math);
        const boxArea = pState.box && pState.box.w > 0 && pState.box.h > 0 ? pState.box.w * pState.box.h : 0;
        const isContainerBox = Boolean(!defObj.glowD && !defObj.glowPts && defObj.autoGlow !== true && (defObj.plotBox || boxArea > 0.16 * STAGE_W * STAGE_H));
        const wantsAutoGlow = pState.live > 0.002 && defObj.autoGlow !== false && pState.glowClass !== 'none' && !isTextOrFocusNum && !pState.hasSubFocus && !isContainerBox;
        if (hasLayerGlow || wantsAutoGlow) {
          withPartTransform(pState, (partCtx, drawState) => {
            if (hasLayerGlow) {
              defObj.layers.glow(S, drawState, partCtx);
            } else if (wantsAutoGlow && typeof S.focusGlow === 'function') {
              const gTarget = defObj.glowD || defObj.glowPts || null;
              if (gTarget) {
                const isFilledBody = pState.glowClass === 'body' || pState.glowClass === 'disc';
                S.focusGlow(gTarget, { tok: pState.glowTok, live: pState.live, fill: isFilledBody });
              }
            }
          });
        }
      }

      // Layer 3: content (asset parts, Ink.fx, focusNum F4-C, math/labels, unknown state)
      for (const { pState, def, defObj } of visibleParts) {
        withPartTransform(pState, (partCtx, drawState, capS) => {
          if (pState.docked) {
            if (typeof defObj.drawDock === 'function') {
              defObj.drawDock(S, pState.dockBox, drawState, partCtx);
            } else {
              drawDockChipDefault(S, pState.dockBox, pState, defObj, numbers);
            }
            return;
          }
          if (typeof def === 'function') {
            def(capS, drawState, partCtx);
          } else {
            if (defObj.layers && typeof defObj.layers.content === 'function') {
              defObj.layers.content(capS, drawState, partCtx);
            }
            if (typeof defObj.draw === 'function') {
              defObj.draw(capS, drawState, partCtx);
            }
            if (defObj.focusNum && (typeof capS.focusNum === 'function' || typeof capS.num === 'function')) {
              const fn = isPlainObj(defObj.focusNum) ? defObj.focusNum : { value: defObj.focusNum };
              const rawVal = typeof fn.value === 'string' ? interpolateString(fn.value, numbers) : fn.value;
              const numVal = Number(rawVal);
              const fx = fn.x != null ? fn.x : (pState.box ? pState.box.x + pState.box.w * 0.5 : STAGE_W * 0.5);
              const fy = fn.y != null ? fn.y : (pState.box ? pState.box.y + pState.box.h * 0.5 : STAGE_H * 0.5);
              const drawFn = typeof capS.focusNum === 'function' ? capS.focusNum : capS.num;
              const fnBaseA = fn.a != null ? fn.a : 1;
              const fnSpot = fn.focus ? partCtx.spot(fn.focus, { a: fnBaseA }) : null;
              const fnLive = fnSpot ? fnSpot.live : (pState.hasSubFocus ? 0 : (pState.live > 0.002 ? pState.live : (fn.live != null ? fn.live : 0)));
              drawFn.call(capS, fx, fy, Number.isFinite(numVal) ? numVal : 0, Object.assign({}, fn, {
                live: fnLive,
                a: fnBaseA,
                ...(fnSpot ? { _focusGroup: fnSpot._focusGroup, _focusRank: fnSpot._focusRank, _spotDimmed: fnSpot._spotDimmed } : {}),
              }));
            }
            if (defObj.math && typeof capS.math === 'function') {
              const m = defObj.math;
              const tex = interpolateString(String(m.tex != null ? m.tex : m), numbers);
              const mx = m.x != null ? m.x : (pState.box ? pState.box.x + pState.box.w * 0.5 : STAGE_W * 0.5);
              const my = m.y != null ? m.y : (pState.box ? pState.box.y + pState.box.h * 0.5 : STAGE_H * 0.5);
              const mBaseA = isPlainObj(m) && m.a != null ? m.a : 1;
              const mBox = capS.math(mx, my, tex, Object.assign({}, isPlainObj(m) ? m : {}, {
                id: pState.id,
                live: pState.hasSubFocus ? 0 : pState.live,
                rejected: Boolean(m.rejected),
                a: mBaseA,
              }));
              if (mBox) {
                mergeRejectBox(pState.id, mBox);
              }
            }
            if (defObj.label && typeof capS.label === 'function') {
              const lb = defObj.label;
              const str = interpolateString(String(lb.text != null ? lb.text : lb), numbers);
              const lx = lb.x != null ? lb.x : (pState.box ? pState.box.x + pState.box.w * 0.5 : STAGE_W * 0.5);
              const ly = lb.y != null ? lb.y : (pState.box ? pState.box.y + pState.box.h * 0.5 : STAGE_H * 0.5);
              const lbBaseA = isPlainObj(lb) && lb.a != null ? lb.a : 1;
              const lbSpot = lb.focus ? partCtx.spot(lb.focus, { a: lbBaseA }) : null;
              const lbLive = lbSpot ? lbSpot.live : (pState.hasSubFocus ? 0 : pState.live);
              capS.label(lx, ly, str, Object.assign({ font: 'labelVideo', c: 'mathInk', size: 48, preserveCase: true }, isPlainObj(lb) ? lb : {}, {
                live: lbLive,
                a: lbBaseA,
                ...(lbSpot ? { _focusGroup: lbSpot._focusGroup, _focusRank: lbSpot._focusRank, _spotDimmed: lbSpot._spotDimmed } : {}),
              }));
            }
          }

          if (pState.unknown && pState.box && defObj.unknownBox !== false) {
            const b = pState.box;
            if (typeof S.rect === 'function') {
              S.rect(b.x, b.y, b.w, b.h, {
                c: 'mute', w: 2.5, dash: '10 8', fill: null, wobble: 0, reg: true, a: 1,
              });
            }
            if (Ink.fx && typeof Ink.fx.qMark === 'function') {
              Ink.fx.qMark(S, b.x + b.w - 18, b.y + 18, 28, { style: 'cloud', c: 'mute', a: Math.min(1, (pState.baseA != null ? pState.baseA : pState.effA) + 0.3) });
            }
          }
        }, { captureKeys: true, _onBox: (box) => mergeRejectBox(pState.id, box) });
      }

      // Layer 4: veil (optional spotDim paper veil)
      const overlayAnchors = frame.camAnchors || assets.anchors;
      for (const { pState, defObj } of visibleParts) {
        if (defObj.layers && typeof defObj.layers.veil === 'function') {
          withPartTransform(pState, (_partCtx, drawState) => defObj.layers.veil(S, drawState, ctx));
        }
      }

      // Layer 5: over (active focusMark container keylines on non-text panels, Ink.cue overlays & T2-7 provenance travel)
      for (const { pState, defObj } of visibleParts) {
        if (pState.docked) continue;
        const hasLayerOver = defObj.layers && typeof defObj.layers.over === 'function';
        const isTextOnly = Boolean(defObj.focusNum || defObj.label || defObj.tag || defObj.math);
        const wantsChosenKeyline = pState.chosen && pState.box && typeof S.rect === 'function' && !isTextOnly;
        if (hasLayerOver || wantsChosenKeyline) {
          withPartTransform(pState, (partCtx, drawState, capS) => {
            if (hasLayerOver) defObj.layers.over(capS, drawState, partCtx);
            if (wantsChosenKeyline) {
              const b = pState.box;
              S.rect(b.x - 4, b.y - 4, b.w + 8, b.h + 8, {
                c: 'c3', w: 3.5, fill: null, wobble: 0, reg: true, a: 1, r: 8,
              });
            }
          }, { captureKeys: hasLayerOver });
        }
      }
      for (const cp of frame.activeCuePlans) {
        if (Ink.cue && typeof Ink.cue.overlay === 'function' && cp.plan.cues.length) {
          Ink.cue.overlay(S, { cues: cp.plan.cues }, cp.localT, overlayAnchors, { dark, readouts: numbers });
        }
      }
      for (const pv of frame.activeProvenance || []) {
        if (!(pv.a > 0.002)) continue;
        const drawProv = () => {
          const useMath = Boolean(pv.isMath || (Ink.isWholeMathExpression && Ink.isWholeMathExpression(pv.text)));
          if (pv.p > 0.02 && typeof S.path === 'function') {
            const pts = [];
            const steps = 16;
            for (let si = 0; si <= steps; si++) {
              const u = pv.p * (si / steps);
              pts.push([
                mix(pv.fromPt[0], pv.toPt[0], u),
                mix(pv.fromPt[1], pv.toPt[1], u) - pv.arcLift * Math.sin(Math.PI * u),
              ]);
            }
            const trimDist = useMath ? 34 : 30;
            let accLen = 0;
            for (let si = 1; si < pts.length; si++) {
              accLen += Math.hypot(pts[si][0] - pts[si - 1][0], pts[si][1] - pts[si - 1][1]);
            }
            if (accLen > trimDist + 8) {
              const targetLen = accLen - trimDist;
              const trimmed = [pts[0]];
              let curLen = 0;
              for (let si = 1; si < pts.length; si++) {
                const segLen = Math.hypot(pts[si][0] - pts[si - 1][0], pts[si][1] - pts[si - 1][1]);
                if (curLen + segLen >= targetLen) {
                  const rem = segLen > 1e-6 ? clamp((targetLen - curLen) / segLen, 0, 1) : 0;
                  trimmed.push([
                    mix(pts[si - 1][0], pts[si][0], rem),
                    mix(pts[si - 1][1], pts[si][1], rem),
                  ]);
                  break;
                }
                trimmed.push(pts[si]);
                curLen += segLen;
              }
              if (trimmed.length >= 2) {
                S.path(trimmed, { c: pv.c, w: 3, pen: '4b', dash: '10 8', fill: null, a: pv.a * 0.55, dimExempt: true });
              }
            }
          }
          if (pv.text) {
            const effPvText = useMath && Ink.unwrapMathDelimiters ? Ink.unwrapMathDelimiters(pv.text) : pv.text;
            const texPromoted = useMath
              ? String(effPvText).replace(/\\tfrac\b/g, '\\dfrac')
              : effPvText;
            if (useMath && typeof S.math === 'function') {
              S.math(pv.x, pv.y, texPromoted, {
                c: pv.c,
                size: Math.max(52, Math.round((pv.size || 46) * 1.25)),
                anchor: 'middle',
                live: 1,
                a: pv.a,
                dimExempt: true,
                focus: false,
              });
            } else if (typeof S.label === 'function') {
              S.label(pv.x, pv.y, effPvText, {
                c: pv.c,
                size: pv.size || 46,
                font: 'tabular',
                preserveCase: true,
                anchor: 'middle',
                live: 1,
                a: pv.a,
                dimExempt: true,
              });
            }
          }
        };
        if (typeof S.g === 'function') S.g({ dim: false }, drawProv);
        else drawProv();
      }

      // Layer 6: reject (R3 Margin bracket on rejected parts; top->bottom draw-on with rejectedP)
      for (const { pState, defObj } of visibleParts) {
        if (defObj.layers && typeof defObj.layers.reject === 'function') {
          withPartTransform(pState, (_partCtx, drawState) => defObj.layers.reject(S, drawState, ctx));
        }
        if (pState.rejected && typeof S.rejectMark === 'function') {
          const explicitBox = toRectBox(defObj.rejectBox || defObj.strikeBox);
          const declaredRejBox = explicitBox || toRectBox(pState.box);
          const renderedBox = !explicitBox ? capturedRejectBoxes[pState.id] : null;
          const baseRejBox = explicitBox || (renderedBox ? null : declaredRejBox);
          const rejBox = renderedBox || (baseRejBox
            ? {
                x: baseRejBox.x + (pState.dx || 0),
                y: baseRejBox.y + (pState.dy || 0),
                w: baseRejBox.w,
                h: baseRejBox.h,
              }
            : null);
          const rejA = clamp((pState.rawA != null ? pState.rawA : 1) * (pState.offFrameA != null ? pState.offFrameA : 1), 0, 1);
          if (rejBox && pState.rejectedP > 0.002 && rejA > 0.002) {
            S.rejectMark(rejBox, {
              id: pState.id,
              p: pState.rejectedP,
              a: rejA,
              rejectNote: pState.rejectNote || pState.rejectTag || null,
              noteAt: defObj.rejectNoteAt || null,
              noteSize: defObj.rejectNoteSize || 40,
              minBracketH: Math.max(104, Math.min(140, declaredRejBox ? declaredRejBox.h : 104)),
              stageCoords: Boolean(renderedBox),
            });
          }
        }
      }

      // Layer 7: Q-B think/predict/compute card (renders strictly above Layers 1-6; dims & Rose-blurs everything behind it)
      if (frame.think.active && Ink.fx && typeof Ink.fx.run === 'function') {
        const th = frame.think.op;
        const thTargetRaw = th.target && (overlayAnchors[th.target] || assets.anchors[th.target]);
        const thBox = toRectBox(th.box) || toRectBox(thTargetRaw) || { x: SAFE.x0, y: SAFE.y0, w: SAFE.x1 - SAFE.x0, h: SAFE.y1 - SAFE.y0 };
        Ink.fx.run(S, 'ponder', { box: thBox, anchors: overlayAnchors }, frame.think.p, {
          u: frame.think.u,
          hold: frame.think.hold,
          prompt: interpolateString(th.prompt, numbers),
          dim: th.dim,
          badgeC: th.badgeC,
        });
      }
    });

    const snapAtT = Object.assign({}, cachedAtT || {}, frameCapturedRaw);
    for (const [k, rawBox] of Object.entries(frameCapturedRaw)) {
      if (frame.keyBoxes && !(assets && assets.anchors && assets.anchors[k])) {
        const colIdx = k.indexOf(':');
        const pid = colIdx > 0 ? k.slice(0, colIdx) : null;
        const ps = pid && frame.partStates ? frame.partStates[pid] : null;
        frame.keyBoxes[k] = {
          x: rawBox.x + (ps && ps.dx ? ps.dx : 0),
          y: rawBox.y + (ps && ps.dy ? ps.dy : 0),
          w: rawBox.w,
          h: rawBox.h,
        };
      }
    }
    localState._rawMeasuredKeyBoxes = snapAtT;
    localState._measuredAtT = tKey;
    if (Object.keys(snapAtT).length > 0) {
      if (!localState._rawMeasuredKeyBoxesByT.has(tKey) && localState._rawMeasuredKeyBoxesByT.size >= 256) {
        const oldestT = localState._rawMeasuredKeyBoxesByT.keys().next().value;
        localState._rawMeasuredKeyBoxesByT.delete(oldestT);
      }
      localState._rawMeasuredKeyBoxesByT.set(tKey, snapAtT);
    }
    const mergedKeyBoxes = Object.assign({}, frame.keyBoxes || {});
    localState.measuredKeyBoxes = mergedKeyBoxes;

    // Macro cut corner brackets sit cleanly at plate level (no "cut n / N" text)
    if (frame.macroBrackets > 0.01) {
      drawMacroBrackets(S, frame.macroBrackets);
    }

    if (S) {
      const btCur = frame.beat;
      const fgParts = visibleParts.filter(({ id, pState, defObj }) => (
        !pState.docked
        && !pState.landmark
        && id !== 'title'
        && !defObj.title
        && !defObj.isTitle
        && !defObj.landmark
      ));
      const beatFocusOpsCount = btCur
        ? srcTl.focusOps.filter((op) => (maxSceneIndex == null || op.sceneIndex == null || op.sceneIndex <= maxSceneIndex) && op.t >= btCur.start - 1e-4 && op.t < btCur.end - 1e-4 && !op.release).length
        : 0;
      S._videoAttention = {
        beatId: btCur ? btCur.id : null,
        beatKind: btCur && btCur.beat ? (btCur.beat.kind || null) : null,
        sceneId: btCur ? (btCur.sceneId || null) : (frame.sceneId || null),
        clauseCount: btCur && Array.isArray(btCur.clauses) ? btCur.clauses.length : 1,
        clauseIdx: frame.clauseIdx,
        partCount: fgParts.length,
        activeParts: fgParts.map(({ id }) => id),
        focusTargets: Array.isArray(frame.activeFocusIds) ? frame.activeFocusIds.slice() : [],
        twins: Array.isArray(frame.twins) ? frame.twins.slice() : [],
        hasTwins: Boolean(frame.hasTwins),
        allKnown: Boolean(frame.allKnown),
        spotlightActive: Boolean(frame.spotlightActive),
        hasSubFocus: visibleParts.some(({ pState }) => Boolean(pState.hasSubFocus)),
        zoomActive: Boolean(frame.cam && Number(frame.cam.scale) > 1.05),
        camScale: frame.cam && frame.cam.scale ? Number(frame.cam.scale) : 1,
        beatFocusOpsCount,
        dimOthers: frame.dimOthers,
        focusWeights: frame.focusWeights || {},
        releasing: Boolean(frame.releasing),
        focusSignature: (frame.activeFocusIds || []).slice().sort().join(','),
        keyBoxes: mergedKeyBoxes,
      };
    }

    if (typeof onFrame === 'function') onFrame(frame);
    return frame;
  }

  function evalFocusTimeline(timeline, dt, opts) {
    const srcTl = (timeline && timeline.fullTimeline) || timeline;
    if (!srcTl || !Array.isArray(srcTl.focusOps)) return [];
    const stepRaw = dt != null ? Number(dt) : 0.04;
    const step = Number.isFinite(stepRaw) && stepRaw > 0 ? Math.max(0.005, stepRaw) : 0.04;
    const isDark = typeof opts === 'boolean' ? opts : Boolean(opts && opts.dark);
    const totalDur = Math.max(0, Number(timeline.dur) || 0);
    const out = [];
    for (let idx = 0; ; idx++) {
      const rawT = idx * step;
      const localT = rawT >= totalDur - 1e-6 ? totalDur : roundSec(rawT);
      const mapped = mapLocalToGlobalTime(timeline, localT);
      const bt = findBeatForMapped(srcTl.beats || [], mapped.globalT, mapped);
      const att = evalAttentionAt(srcTl.focusOps, mapped.globalT, isDark, mapped.maxSceneIndex);
      out.push({
        t: localT,
        globalT: mapped.globalT,
        sceneId: mapped.sceneId || (bt && bt.sceneId) || att.sceneId || null,
        focusWeights: att.focusWeights,
        dimOthers: att.dimOthers,
        spotlightActive: Boolean(att.spotlightActive),
        releasing: Boolean(att.releasing),
      });
      if (localT >= totalDur - 1e-6) break;
    }
    return out;
  }

  // ---------- Ink.mount Wrapper for window.__ink.holds, keyframes & beats ----------
  function resolvePalIsDark(palOpt) {
    if (palOpt && typeof palOpt === 'object') return Boolean(palOpt.dark || palOpt.id === 'night');
    if (typeof palOpt === 'string' && palOpt) {
      if (Ink._palettes && Ink._palettes[palOpt]) return Boolean(Ink._palettes[palOpt].dark);
      return palOpt === 'night';
    }
    return false;
  }

  function attachHoldsToGlobal(sceneDef, getDark) {
    if (typeof global === 'undefined' || !global.__ink || !sceneDef) return;
    const id = sceneDef.id;
    const holds = sceneDef.holds || (Ink._holds && Ink._holds[id]) || null;
    const keyframes = sceneDef.keyframes || (Ink._keyframes && Ink._keyframes[id]) || null;
    const beats = sceneDef.beats || (Ink._beats && Ink._beats[id]) || null;
    const evalFn = sceneDef.evalFocusTimeline || (Ink._evalFocusTimeline && Ink._evalFocusTimeline[id]) || null;
    if (holds) global.__ink.holds = holds;
    if (keyframes) global.__ink.keyframes = keyframes;
    if (beats) global.__ink.beats = beats;
    if (typeof evalFn === 'function') {
      global.__ink.evalFocusTimeline = (dt, evalOpts) => {
        if (evalOpts !== undefined) return evalFn(dt, evalOpts);
        const darkNow = typeof getDark === 'function' ? Boolean(getDark()) : false;
        return evalFn(dt, { dark: darkNow });
      };
    } else if ('evalFocusTimeline' in global.__ink) {
      delete global.__ink.evalFocusTimeline;
    }
  }

  function ensureMountHook() {
    if (typeof Ink.mount !== 'function' || Ink.mount._videoWrapped) return;
    const origMount = Ink.mount;
    const wrappedMount = function (el, opts) {
      const o = opts || {};
      let curDark = resolvePalIsDark(o.pal);
      const ctrl = origMount.call(this, el, o);
      if (!o.skipGlobal && ctrl) {
        const sDef = typeof o.scene === 'string' ? Ink.scene(o.scene) : o.scene;
        attachHoldsToGlobal(sDef, () => curDark);
        if (typeof ctrl.set === 'function') {
          const origSet = ctrl.set;
          ctrl.set = function (patch) {
            if (patch && patch.pal !== undefined) curDark = resolvePalIsDark(patch.pal);
            origSet.call(this, patch);
            if (patch && patch.scene) {
              const nextDef = typeof patch.scene === 'string' ? Ink.scene(patch.scene) : patch.scene;
              attachHoldsToGlobal(nextDef, () => curDark);
            }
          };
          if (typeof global !== 'undefined' && global.__ink && global.__ink.set === origSet) {
            global.__ink.set = ctrl.set;
          }
        }
      }
      return ctrl;
    };
    wrappedMount._videoWrapped = true;
    Ink.mount = wrappedMount;
  }

  // ---------- Ink.video.register ----------
  function register(episodeSpec, assetsModule, cuesData, opts) {
    if (!episodeSpec || typeof episodeSpec !== 'object') {
      throw new Error('Ink.video.register: episodeSpec object required');
    }
    const o = opts || {};
    const sceneId = String(o.id || (o.sceneId ? o.sceneId : (episodeSpec.id || 'video-episode')));
    const timeline = compileTimeline(episodeSpec, cuesData, o);
    const stateRef = o._stateRef || {
      numbers: o.numbers || null,
      knobs: o.knobs || null,
      _rawMeasuredKeyBoxes: {},
      _rawMeasuredKeyBoxesByT: new Map(),
      _measuredAtT: null,
      measuredKeyBoxes: {},
    };
    if (!stateRef._rawMeasuredKeyBoxes) stateRef._rawMeasuredKeyBoxes = {};
    if (!(stateRef._rawMeasuredKeyBoxesByT instanceof Map)) stateRef._rawMeasuredKeyBoxesByT = new Map();
    if (stateRef._measuredAtT === undefined) stateRef._measuredAtT = null;
    if (!stateRef.measuredKeyBoxes) stateRef.measuredKeyBoxes = {};
    let lastFrame = null;

    if (typeof Ink.scene !== 'function') {
      throw new Error('Ink.video.register: Ink.scene not loaded (load engine/ink.js before engine/video-stage.js)');
    }

    ensureMountHook();

    const sceneDef = Ink.scene({
      id: sceneId,
      dur: timeline.dur,
      _videoStage: true,
      clipToPlate: o.clipToPlate !== false,
      pen: o.pen != null ? o.pen : (episodeSpec.pen != null && episodeSpec.pen !== '' ? episodeSpec.pen : '4b'),
      duotone: o.duotone !== undefined ? o.duotone : episodeSpec.duotone,
      draw(S, t) {
        lastFrame = renderFrame(S, t, timeline, assetsModule, o, stateRef, o.onFrame);
      },
    });

    const beatsMeta = timeline.beats.map((bt) => ({
      id: bt.id,
      sceneId: bt.sceneId,
      start: bt.start,
      end: bt.end,
      globalStart: bt.globalStart != null ? bt.globalStart : bt.start,
      globalEnd: bt.globalEnd != null ? bt.globalEnd : bt.end,
      dur: bt.dur,
      voiceStart: bt.voiceStart,
      voiceEnd: bt.voiceEnd,
      speechDur: roundSec(Math.max(0, bt.voiceEnd - bt.voiceStart)),
      pauses: (bt.pauses || []).map((p) => ({ start: p.start, end: p.end, sec: p.sec, ...(p.kind ? { kind: p.kind } : {}) })),
      kind: bt.beat && bt.beat.kind ? bt.beat.kind : null,
      isSoloTitle: Boolean(bt.beat && (bt.beat.kind === 'title' || bt.beat.soloTitle)),
    }));

    const evalFocusTimelineFn = (dt, evalOpts) => evalFocusTimeline(timeline, dt, evalOpts);

    sceneDef.holds = timeline.holds;
    sceneDef.keyframes = timeline.keyframes;
    sceneDef.beats = beatsMeta;
    sceneDef.pointPauseSec = timeline.pointPauseSec;
    sceneDef.evalFocusTimeline = evalFocusTimelineFn;
    Ink._holds = Ink._holds || {};
    Ink._holds[sceneId] = timeline.holds;
    Ink._keyframes = Ink._keyframes || {};
    Ink._keyframes[sceneId] = timeline.keyframes;
    Ink._beats = Ink._beats || {};
    Ink._beats[sceneId] = beatsMeta;
    Ink._evalFocusTimeline = Ink._evalFocusTimeline || {};
    Ink._evalFocusTimeline[sceneId] = evalFocusTimelineFn;
    Ink._meta = Ink._meta || {};
    Ink._meta[sceneId] = Object.assign({}, Ink._meta[sceneId] || {}, {
      id: sceneId,
      kind: 'video',
      comp: 'timed',
      dur: timeline.dur,
      pointPauseSec: timeline.pointPauseSec,
      holds: timeline.holds,
      keyframes: timeline.keyframes,
      beats: beatsMeta,
      isDraft: timeline.isDraft,
    });

    return {
      id: sceneId,
      scene: sceneDef,
      timeline,
      dur: timeline.dur,
      pointPauseSec: timeline.pointPauseSec,
      holds: timeline.holds,
      keyframes: timeline.keyframes,
      beats: beatsMeta,
      evalFocusTimeline: evalFocusTimelineFn,
      getLastFrame() { return lastFrame; },
      getMeasuredKeyBoxes() { return Object.assign({}, stateRef.measuredKeyBoxes); },
    };
  }

  // ---------- Ink.video.createClassAdapter ----------
  function computeToyNumbers(toyModule, knobState, fallback) {
    if (toyModule && typeof toyModule.compute === 'function') return toyModule.compute(Object.assign({}, knobState));
    if (typeof toyModule === 'function') return toyModule(Object.assign({}, knobState));
    return fallback || {};
  }

  function resolveMoveTime(move, bt, state) {
    if (!bt) return 0;
    const st = state || {};
    if (st.activeClause != null) {
      const ci = Number(st.activeClause);
      const cl = bt.clauses[ci];
      if (cl) return roundSec(Math.min(cl.end, Math.max(cl.start, (cl.start + cl.end) * 0.5)));
    }
    if (st.paused && (move && move.hold || bt.pauses.length || resolveBeatStop(bt.beat))) {
      if (bt.pauses.length) return bt.pauses[0].start;
      return roundSec(Math.min(bt.end - 0.05, bt.voiceEnd + 0.4));
    }
    const cueAt = move && move.cueAt != null ? move.cueAt : 'end';
    if (cueAt === 'end') return roundSec(Math.max(bt.start, bt.end - 0.12));
    if (cueAt === 'start') return bt.start;
    if (typeof cueAt === 'number' && Number.isFinite(cueAt)) return roundSec(clamp(bt.start + cueAt, bt.start, bt.end));
    return resolveSubCueTime(cueAt, bt, 0);
  }

  function createClassAdapter(episode, assetsModule, cuesData, toyModule, opts) {
    if (!episode || typeof episode !== 'object') {
      throw new Error('Ink.video.createClassAdapter: episode object required');
    }
    const o = opts || {};
    const knobDefs = Array.isArray(episode.class && episode.class.knobs) ? episode.class.knobs : [];
    const knobState = {};
    for (const k of knobDefs) {
      if (k && k.id) knobState[k.id] = k.value != null ? Number(k.value) : 0;
    }
    if (o.knobs && typeof o.knobs === 'object') {
      Object.assign(knobState, o.knobs);
    }

    const stateRef = {
      numbers: computeToyNumbers(toyModule, knobState, o.numbers || null),
      knobs: knobState,
    };

    const classMovesRaw = (episode.class && Array.isArray(episode.class.moves) && episode.class.moves.length)
      ? episode.class.moves
      : null;

    const regId = o.sceneId || o.id || `${episode.id || 'episode'}-class`;
    let lastFrame = null;

    const reg = register(episode, assetsModule, cuesData, {
      id: regId,
      clipToPlate: true,
      _stateRef: stateRef,
      draftWpm: o.draftWpm,
      pointPauseSec: o.pointPauseSec,
      onFrame(fr) { lastFrame = fr; },
    });

    const timeline = reg.timeline;
    const moves = classMovesRaw
      ? classMovesRaw.map((m, idx) => Object.assign({ index: idx }, m))
      : timeline.beats.map((bt, idx) => ({
          index: idx,
          id: bt.id,
          fig: idx + 1,
          beatId: bt.id,
          sceneId: bt.sceneId,
          cueAt: 'end',
        }));

    let ctrl = null;
    let curMoveIdx = 0;
    let curClauseIdx = null;
    let curT = 0;
    let curPaused = false;
    let curLook = o.look || 'plate';
    let curPal = o.pal || 'rose';
    let readyPromise = Promise.resolve(true);

    const resolveMoveEntry = (moveOrIndex) => {
      if (typeof moveOrIndex === 'number' && Number.isFinite(moveOrIndex)) {
        const idx = clamp(Math.floor(moveOrIndex), 0, Math.max(0, moves.length - 1));
        return { idx, move: moves[idx] || null };
      }
      const key = String(moveOrIndex || '');
      const idxById = moves.findIndex((m) => m.id === key || m.beatId === key);
      if (idxById >= 0) return { idx: idxById, move: moves[idxById] };
      const figNum = Number(moveOrIndex);
      if (Number.isFinite(figNum) && figNum >= 1) {
        const idxByFig = clamp(Math.floor(figNum) - 1, 0, Math.max(0, moves.length - 1));
        return { idx: idxByFig, move: moves[idxByFig] || null };
      }
      return { idx: 0, move: moves[0] || null };
    };

    const beatForMove = (move) => {
      if (!move) return timeline.beats[0] || null;
      if (move.beatId && timeline.beatsById[move.beatId]) return timeline.beatsById[move.beatId];
      if (move.sceneId) {
        const scBt = timeline.beats.find((b) => b.sceneId === move.sceneId);
        if (scBt) return scBt;
      }
      return timeline.beats[clamp(move.index || 0, 0, Math.max(0, timeline.beats.length - 1))] || null;
    };

    const seekNow = (tVal) => {
      curT = clamp(Number(tVal) || 0, 0, timeline.dur);
      if (ctrl && typeof ctrl.seek === 'function') ctrl.seek(curT);
      return curT;
    };

    const resolvePalName = (palArg, darkHint) => {
      if (typeof palArg === 'string' && palArg) return palArg;
      if (palArg && typeof palArg === 'object') {
        if (palArg.id) return String(palArg.id);
        if (palArg.dark) return 'night';
      }
      if (darkHint != null) return darkHint ? 'night' : 'rose';
      return curPal;
    };

    const adapter = {
      id: reg.id,
      timeline,
      moves,
      get ready() { return readyPromise; },

      mount(container, mountOpts) {
        const mIn = mountOpts || {};
        // InkClassShell calls stage.mount(stageEl, ST) where ST carries ST.pal object, ST.dark, ST.knobs, ST.step.
        const isShellState = Boolean(mIn && ('step' in mIn || 'still' in mIn || (mIn.pal && typeof mIn.pal === 'object')));
        if (mIn.knobs && typeof mIn.knobs === 'object' && Object.keys(mIn.knobs).length) {
          Object.assign(knobState, mIn.knobs);
          stateRef.numbers = computeToyNumbers(toyModule, knobState, stateRef.numbers);
        }
        curPal = resolvePalName(mIn.pal, mIn.dark);
        if (typeof mIn.look === 'string' && mIn.look) curLook = mIn.look;
        const mo = {
          scene: (!isShellState && mIn.scene) ? mIn.scene : reg.id,
          look: curLook,
          pal: curPal,
          t: (!isShellState && mIn.t != null) ? Number(mIn.t) : curT,
          ui: (!isShellState && mIn.ui != null) ? Boolean(mIn.ui) : false,
          seed: !isShellState ? mIn.seed : undefined,
          skipGlobal: !isShellState ? mIn.skipGlobal : undefined,
          clipToPlate: true,
        };
        if (ctrl && typeof ctrl.destroy === 'function') ctrl.destroy();
        ctrl = Ink.mount(container, mo);
        readyPromise = ctrl && ctrl.ready ? ctrl.ready : Promise.resolve(true);
        if (moves.length) {
          adapter.setMove(curMoveIdx, { paused: curPaused, activeClause: curClauseIdx });
        }
        return ctrl;
      },

      setMove(moveIndex, state) {
        const st = state || {};
        if (st.knobs && typeof st.knobs === 'object') {
          Object.assign(knobState, st.knobs);
          stateRef.numbers = computeToyNumbers(toyModule, knobState, stateRef.numbers);
        }
        const resolved = resolveMoveEntry(moveIndex);
        curMoveIdx = resolved.idx;
        if (st.paused !== undefined) curPaused = Boolean(st.paused);
        if (st.activeClause !== undefined) curClauseIdx = st.activeClause;
        const bt = beatForMove(resolved.move);
        const targetT = resolveMoveTime(resolved.move, bt, {
          paused: curPaused,
          activeClause: curClauseIdx,
        });
        seekNow(targetT);
        return {
          moveIndex: curMoveIdx,
          move: resolved.move,
          t: curT,
          numbers: stateRef.numbers,
          anchorBox: adapter.getActiveAnchorBox(),
        };
      },

      setKnobs(nextKnobs) {
        if (nextKnobs && typeof nextKnobs === 'object') {
          Object.assign(knobState, nextKnobs);
        }
        stateRef.numbers = computeToyNumbers(toyModule, knobState, stateRef.numbers);
        seekNow(curT);
        return stateRef.numbers;
      },

      setActiveClause(clauseIndex, _matched, stepMeta) {
        if (stepMeta && (stepMeta.beatId || stepMeta.fig != null)) {
          const targetKey = stepMeta.beatId || (Number(stepMeta.fig) - 1);
          curMoveIdx = resolveMoveEntry(targetKey).idx;
        }
        curClauseIdx = clauseIndex == null ? null : Number(clauseIndex);
        const move = moves[curMoveIdx] || null;
        const bt = beatForMove(move);
        const targetT = resolveMoveTime(move, bt, {
          paused: curPaused,
          activeClause: curClauseIdx,
        });
        seekNow(targetT);
        return {
          clauseIndex: curClauseIdx,
          t: curT,
          anchorBox: adapter.getActiveAnchorBox(),
        };
      },

      setPalette(palSpec, palObj) {
        curPal = resolvePalName(palSpec, palObj && palObj.dark);
        if (ctrl && typeof ctrl.set === 'function') {
          ctrl.set({ pal: curPal });
          seekNow(curT);
        }
        return curPal;
      },

      resize() {
        if (typeof global !== 'undefined' && typeof global.dispatchEvent === 'function' && typeof global.Event === 'function') {
          try { global.dispatchEvent(new global.Event('resize')); } catch {}
        }
        seekNow(curT);
      },

      getActiveAnchorBox() {
        if (lastFrame && lastFrame.activeAnchorBox) {
          const b = lastFrame.activeAnchorBox;
          return { x: b.x, y: b.y, w: b.w, h: b.h };
        }
        // Compute directly if not yet mounted
        const curAssets = resolveAssets(assetsModule, (moves[curMoveIdx] && moves[curMoveIdx].sceneId) || null, {
          t: curT,
          numbers: stateRef.numbers,
          knobs: knobState,
        });
        const fr = evaluateFrame(timeline, curT, curAssets, false, stateRef.numbers);
        const b = fr.activeAnchorBox;
        return { x: b.x, y: b.y, w: b.w, h: b.h };
      },

      // InkClassShell stage bridge (engine/class-shell.js calls stage.mount(el, ST) and stage.draw(ST))
      draw(ST) {
        if (!ST) return;
        if (ST.knobs && typeof ST.knobs === 'object') {
          Object.assign(knobState, ST.knobs);
          stateRef.numbers = computeToyNumbers(toyModule, knobState, stateRef.numbers);
        }
        const moveKey = ST.step != null ? clamp(Number(ST.step) - 1, 0, Math.max(0, moves.length - 1)) : curMoveIdx;
        const resolved = resolveMoveEntry(moveKey);
        curMoveIdx = resolved.idx;
        curPaused = Boolean(ST.paused);
        if (ST.activeClause !== undefined) curClauseIdx = ST.activeClause;
        const bt = beatForMove(resolved.move);
        const endT = resolveMoveTime(resolved.move, bt, {
          paused: curPaused,
          activeClause: curClauseIdx,
        });
        const u = ST.u != null ? clamp(Number(ST.u), 0, 1) : 1;
        const tTarget = (u >= 1 || !bt) ? endT : mix(bt.start, endT, u);
        seekNow(tTarget);
      },

      getNumbers() {
        return stateRef.numbers;
      },

      getState() {
        return {
          moveIndex: curMoveIdx,
          clauseIndex: curClauseIdx,
          t: curT,
          paused: curPaused,
          knobs: Object.assign({}, knobState),
          numbers: stateRef.numbers,
          anchorBox: adapter.getActiveAnchorBox(),
        };
      },

      destroy() {
        if (ctrl && typeof ctrl.destroy === 'function') ctrl.destroy();
        ctrl = null;
        lastFrame = null;
      },
    };

    return adapter;
  }

  Ink.video = {
    STAGE_W,
    STAGE_H,
    PLATE,
    SAFE,
    DEFAULTS,
    POINT_PAUSE_SEC,
    pointPauseSec: POINT_PAUSE_SEC,
    SHOT_VERBS,
    NOOP_ZOOM_MIN_SCALE,
    Q_ENTER_SEC,
    Q_EXIT_SEC,
    Q_HOLD_MIN_SEC,
    resolveZoomScale,
    checkNoopZoom,
    parsePauseSegments,
    stripPauseTags,
    draftBeatTiming,
    interpolateString,
    interpolateValue,
    compileTimeline,
    resolveSceneRange,
    applySceneRange,
    mapLocalToGlobalTime,
    evaluateFrame,
    evalFocusTimeline,
    register,
    createClassAdapter,
  };
})(typeof window !== 'undefined' ? window : globalThis);
