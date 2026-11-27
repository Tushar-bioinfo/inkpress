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
  const PAUSE_TAG_SOURCE = '\\[\\s*pause(?:\\s+(?:(breath|short)|([+-]?(?:\\d+\\.?\\d*|\\.\\d+))\\s*(?:secs?|s)?))?\\s*\\]';

  const DEFAULTS = Object.freeze({
    leadSec: 0.6,
    holdSec: 2.4,
    resultHoldSec: 3.2,
    predictHoldSec: 5.5,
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
  });

  function isPlainObj(v) {
    return Boolean(v && typeof v === 'object' && !Array.isArray(v));
  }

  function toList(val) {
    if (val == null) return [];
    if (Array.isArray(val)) return val.filter((x) => x != null && x !== '').map(String);
    return [String(val)];
  }

  function roundSec(v) {
    return Number(Number(v || 0).toFixed(4));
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
    return dark ? 0.42 : ((Ink.riso && Ink.riso.ROSE_FOCUS && Ink.riso.ROSE_FOCUS.dim != null) ? Ink.riso.ROSE_FOCUS.dim : 0.20);
  }
  function focusFadeSec() {
    return (Ink.riso && Ink.riso.ROSE_FOCUS && Ink.riso.ROSE_FOCUS.fadeSec > 0) ? Ink.riso.ROSE_FOCUS.fadeSec : 2.1;
  }
  function smoothstep01(p) {
    const x = clamp(p, 0, 1);
    return x * x * (3 - 2 * x);
  }

  // ---------- Pause Parsing & 124 WPM Draft Timing ----------
  function makePauseRe() {
    return new RegExp(PAUSE_TAG_SOURCE, 'gi');
  }

  function parsePauseSegments(text) {
    const src = String(text == null ? '' : text);
    if (!src.trim()) return [];
    const re = makePauseRe();
    const segs = [];
    let last = 0;
    let m;
    while ((m = re.exec(src)) !== null) {
      const speech = src.slice(last, m.index).replace(/\s+/g, ' ').trim();
      if (speech) segs.push({ kind: 'speech', text: speech });
      let rawSec;
      if (m[1]) {
        rawSec = m[1].toLowerCase() === 'breath' ? PAUSE_BREATH_SEC : PAUSE_DEFAULT_SEC;
      } else if (m[2] !== undefined) {
        rawSec = Number(m[2]);
      } else {
        rawSec = PAUSE_DEFAULT_SEC;
      }
      if (Number.isFinite(rawSec)) {
        const sec = roundSec(clamp(rawSec, PAUSE_MIN_SEC, PAUSE_MAX_SEC));
        segs.push({ kind: 'pause', sec });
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

  function resolveBeatPostHoldSec(beat) {
    const h = beat && beat.holds;
    if (h && Number.isFinite(Number(h.postSec))) return Math.max(0, Number(h.postSec));
    if (beat && Number.isFinite(Number(beat.audioHold))) return Math.max(0, Number(beat.audioHold));
    if (beat && Number.isFinite(Number(beat.holdSec))) return Math.max(0, Number(beat.holdSec));
    if (beat && beat.stop === 'compute') return DEFAULTS.computeHoldSec;
    if (beat && (beat.think || beat.predict || beat.stop)) return DEFAULTS.predictHoldSec;
    if (beat && beat.result) return DEFAULTS.resultHoldSec;
    return DEFAULTS.holdSec;
  }

  function draftBeatTiming(beat, opts) {
    const o = opts || {};
    const wpm = Math.max(60, Number(o.draftWpm || DEFAULT_DRAFT_WPM));
    const narration = String((beat && (beat.narration != null ? beat.narration : beat.say)) || '');
    const segs = parsePauseSegments(narration);
    const hasSpeech = segs.some((s) => s.kind === 'speech');
    const hasAnySeg = segs.length > 0;
    const explicitLead = beat && beat.holds && beat.holds.leadSec != null ? Number(beat.holds.leadSec) : null;
    const leadSec = explicitLead != null && Number.isFinite(explicitLead)
      ? Math.max(0, explicitLead)
      : (hasAnySeg ? DEFAULTS.leadSec : 0);
    const holdSec = resolveBeatPostHoldSec(beat);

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
        pauses.push({
          index: pi++,
          sec: dur,
          beatStartSec: roundSec(cursor),
          beatEndSec: roundSec(cursor + dur),
        });
        cursor += dur;
      }
    }

    const clipDurSec = roundSec(cursor);
    const explicitDur = beat && (beat.durSec != null ? Number(beat.durSec) : (beat.dur != null ? Number(beat.dur) : NaN));
    const minDur = (hasSpeech || clipDurSec > 0) ? (leadSec + clipDurSec + holdSec) : Math.max(2.0, holdSec);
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

    if (atSpec == null || atSpec === 'start' || atSpec === 'beatStart') return bStart;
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
  function extractScenes(episodeSpec, opts) {
    const o = opts || {};
    let scenes = [];
    if (Array.isArray(episodeSpec && episodeSpec.scenes) && episodeSpec.scenes.length) {
      scenes = episodeSpec.scenes.slice();
    } else if (Array.isArray(episodeSpec && episodeSpec.beats)) {
      scenes = [{ id: episodeSpec.id || 's01', beats: episodeSpec.beats, initialParts: episodeSpec.initialParts, layout: episodeSpec.layout }];
    }
    if (o.sceneId) {
      const hit = scenes.find((sc) => sc && sc.id === o.sceneId);
      if (!hit) throw new Error(`Ink.video: scene "${o.sceneId}" not found in episode`);
      return [hit];
    }
    return scenes;
  }

  function nearestPlateEdgeVector(box) {
    if (!box || !(box.w > 0 && box.h > 0)) return [-1, 0];
    const dLeft = Math.max(0, box.x - PLATE.x0);
    const dRight = Math.max(0, PLATE.x1 - (box.x + box.w));
    const dTop = Math.max(0, box.y - PLATE.y0);
    const dBottom = Math.max(0, PLATE.y1 - (box.y + box.h));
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
    const scenes = extractScenes(episodeSpec, o);
    const singleSceneMode = Boolean(o.sceneId);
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
          const vStart = bStart + (singleSceneMode && cue.voiceSceneStartSec != null && cue.sceneBeatStartSec != null
            ? (cue.voiceSceneStartSec - cue.sceneBeatStartSec)
            : leadSec);
          clauses = (cue.clauses || []).map((cl, idx) => ({
            index: cl.index != null ? cl.index : idx,
            text: cl.text || '',
            start: roundSec(vStart + Number(cl.beatStartSec || 0)),
            end: roundSec(vStart + Number(cl.beatEndSec || 0)),
            beatStartSec: Number(cl.beatStartSec || 0),
            beatEndSec: Number(cl.beatEndSec || 0),
          }));
          pauses = (cue.pauses || []).map((p, idx) => ({
            index: p.index != null ? p.index : idx,
            sec: Number(p.sec || 0),
            start: roundSec(vStart + Number(p.beatStartSec || 0)),
            end: roundSec(vStart + Number(p.beatEndSec || 0)),
            beatStartSec: Number(p.beatStartSec || 0),
            beatEndSec: Number(p.beatEndSec || 0),
          }));
        } else {
          isDraft = true;
          const dr = draftBeatTiming(beat, o);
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
            holds.push({ start: p.start, end: p.end, kind: 'pause', beatId });
          }
        }
        if (beatEnd - voiceEnd > 0.08) {
          const isLastBeatOverall = (si === scenes.length - 1) && (bi === scBeats.length - 1);
          const holdKind = (beat && (beat.think || beat.predict || beat.stop))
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
      });
    }

    const dur = roundSec(Math.max(0.5, cursorSec));

    // Compile pure-function timelines for part visibility/lifecycle, attention, think stops, and cameras.
    const compiledParts = compileChores(beats, sceneRanges, dur, keyframes);

    holds.sort((a, b) => a.start - b.start);
    keyframes.sort((a, b) => a.t - b.t);

    // Deduplicate identical keyframe timestamps while preserving distinct kinds if needed
    const cleanKeyframes = [];
    for (const kf of keyframes) {
      const prev = cleanKeyframes[cleanKeyframes.length - 1];
      if (prev && Math.abs(prev.t - kf.t) < 0.02 && prev.beatId === kf.beatId && prev.kind === kf.kind) continue;
      cleanKeyframes.push(kf);
    }

    return {
      dur,
      isDraft,
      beats,
      beatsById,
      sceneRanges,
      holds,
      keyframes: cleanKeyframes,
      partOps: compiledParts.partOps,
      focusOps: compiledParts.focusOps,
      focusRanksByScene: compiledParts.focusRanksByScene,
      stateOps: compiledParts.stateOps,
      cameraOps: compiledParts.cameraOps,
      thinkOps: compiledParts.thinkOps,
      cutawayOps: compiledParts.cutawayOps,
      contrastOps: compiledParts.contrastOps,
      splitOps: compiledParts.splitOps,
      landmarks: compiledParts.landmarks,
      cuePlans: compiledParts.cuePlans,
    };
  }

  function buildEventListForBeat(bt) {
    const b = bt.beat || {};
    const events = [];

    // Beat-level initial structural actions happen at beat start (t = bt.start)
    const hasBeatDirectives = b.reveal || b.show || b.retire || b.replace || b.solo || b.dockChip
      || b.cutaway || b.contrast || b.split || b.zoom || b.spotlight != null
      || b.focus != null || b.release || b.unknown || b.rejected || b.chosen || b.camera || b.cam || b.cues;
    if (hasBeatDirectives) {
      events.push({
        t: bt.start,
        order: 0,
        spec: {
          reveal: b.reveal || b.show,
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
          chosen: b.chosen,
          camera: b.camera || b.cam,
          cues: b.cues,
          spotDim: b.spotDim,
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

  function compileChores(beats, sceneRanges, dur, keyframes) {
    const partOps = {};   // partId -> [{ type, t0, t1, ... }]
    const focusOps = [];  // [{ t, targets, glowClass, glowTok, release, spotDim }]
    const stateOps = [];  // [{ t, partId, state, tag }]
    const cameraOps = []; // [{ t0, t1, from, to, isWide, preset, brackets }]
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

    // Seed any scene 0 initialParts
    if (sceneRanges.length && sceneRanges[0].initialParts) {
      for (const id of sceneRanges[0].initialParts) {
        active.add(id);
        ensurePart(id).push({ type: 'show', t0: 0, t1: 0 });
      }
    }

    const pushShow = (id, t0, enterDur) => {
      active.add(id);
      docked.delete(id);
      ensurePart(id).push({ type: 'show', t0, t1: roundSec(t0 + (enterDur || 0)) });
    };

    const pushRetire = (id, t0, retireDur) => {
      active.delete(id);
      docked.delete(id);
      const rDur = retireDur != null ? Number(retireDur) : DEFAULTS.retireDurSec;
      ensurePart(id).push({ type: 'retire', t0, t1: roundSec(t0 + rDur), drift: DEFAULTS.retireDriftPx });
    };

    const pushDock = (id, t0, dockCfg) => {
      active.add(id);
      docked.add(id);
      ensurePart(id).push({
        type: 'dock',
        t0,
        t1: roundSec(t0 + DEFAULTS.retireDurSec),
        dockCfg: isPlainObj(dockCfg) ? dockCfg : { id },
      });
    };

    // Track camera state for A -> B -> A parity across beats
    let activeCamTarget = null; // null or camSpec
    let activeCamHoldAcross = false;
    let activeCamFromSubCue = false;

    for (let bi = 0; bi < beats.length; bi++) {
      const bt = beats[bi];
      const b = bt.beat || {};
      const isLastBeat = bi === beats.length - 1;

      if (Array.isArray(b.landmarks)) {
        for (const lm of b.landmarks) landmarks.add(String(lm));
      }

      // If previous beat left a zoomed camera active and did NOT opt into holdAcrossBeats,
      // automatically pull back A -> B -> A at the start of this beat.
      if (activeCamTarget && !activeCamHoldAcross && !(b.camera && b.camera === activeCamTarget)) {
        const pullDur = Math.max(1.1, DEFAULTS.cameraDurSec);
        cameraOps.push({
          t0: bt.start,
          t1: roundSec(Math.min(bt.end, bt.start + pullDur)),
          from: activeCamTarget,
          to: null,
          isWide: true,
        });
        activeCamTarget = null;
      }

      // Scene initialParts when entering a new scene
      if (bi === 0 || beats[bi - 1].sceneIndex !== bt.sceneIndex) {
        for (const id of bt.sceneInitialParts || []) {
          if (!active.has(id)) pushShow(id, bt.start, 0);
        }
      }

      const events = buildEventListForBeat(bt);
      for (const ev of events) {
        const sc = ev.spec;
        const t0 = ev.t;

        if (Array.isArray(sc.landmarks)) {
          for (const lm of sc.landmarks) landmarks.add(String(lm));
        }

        // 1. Sequential transitions: replace / solo / retire / dockChip / reveal
        if (sc.replace && isPlainObj(sc.replace)) {
          const outIds = toList(sc.replace.out);
          const inIds = toList(sc.replace.in);
          const rDur = sc.replace.retireDur != null ? Number(sc.replace.retireDur) : DEFAULTS.retireDurSec;
          const bDur = sc.replace.breathSec != null ? Number(sc.replace.breathSec) : DEFAULTS.breathSec;
          const eDur = sc.replace.enterDur != null ? Number(sc.replace.enterDur) : DEFAULTS.enterDurSec;
          for (const id of outIds) pushRetire(id, t0, rDur);
          const enterAt = roundSec(t0 + (outIds.length ? rDur + bDur : 0));
          for (const id of inIds) pushShow(id, enterAt, eDur);
        }

        if (sc.solo) {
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

        if (sc.reveal) {
          const revIds = toList(sc.reveal);
          const eDur = sc.enterDur != null ? Number(sc.enterDur) : DEFAULTS.revealDurSec;
          for (const id of revIds) {
            if (!active.has(id)) pushShow(id, t0, eDur);
          }
        }

        // 1b. Active cinematography: cutaway (micro-mechanism & back-and-forth switches), contrast, split
        if (sc.cutaway) {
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
              });
              activeCamTarget = cwCam;
              activeCamHoldAcross = Boolean(cwCam.holdAcrossBeats);
              pushedCam = true;
            }
            if (cw.focus) {
              focusOps.push({
                t: enterAt,
                sceneId: bt.sceneId || '_default',
                targets: toList(cw.focus),
                glowClass: cw.glowClass || null,
                glowTok: cw.c || 'c3',
                release: false,
                spotDim: cw.spotDim != null ? Number(cw.spotDim) : null,
              });
            }
            const retT = cw.returnAt != null ? resolveSubCueTime(cw.returnAt, bt, 0) : null;
            cutawayOps.push({
              t0: enterAt,
              t1: retT != null ? retT : bt.end,
              to: toIds.slice(),
              saved: outIds.slice(),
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

        if (sc.contrast) {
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
          for (const id of pairIds) {
            if (!active.has(id)) pushShow(id, t0, eDur);
          }
          contrastOps.push({
            t0,
            t1: bt.end,
            parts: pairIds,
            left: pairIds[0] || null,
            right: pairIds[1] || null,
          });
          if (ct.focus) {
            focusOps.push({
              t: t0,
              sceneId: bt.sceneId || '_default',
              targets: toList(ct.focus),
              glowClass: ct.glowClass || null,
              glowTok: ct.c || 'c3',
              release: false,
              spotDim: ct.dim != null ? Number(ct.dim) : null,
            });
          }
          keyframes.push({ t: roundSec(Math.min(bt.end, t0 + eDur + 0.05)), beatId: bt.id, kind: 'contrast' });
        }

        if (sc.split) {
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
          });
          keyframes.push({ t: roundSec(Math.min(bt.end, t0 + eDur + 0.05)), beatId: bt.id, kind: 'split' });
        }

        // 2. Semantic states: unknown / rejected / chosen / settled
        if (sc.unknown) {
          for (const id of toList(sc.unknown)) {
            if (!active.has(id)) pushShow(id, t0, DEFAULTS.revealDurSec);
            stateOps.push({ t: t0, partId: id, state: 'unknown' });
          }
        }
        if (sc.rejected) {
          const list = Array.isArray(sc.rejected) ? sc.rejected : [sc.rejected];
          for (const item of list) {
            if (!item) continue;
            const id = isPlainObj(item) ? String(item.id || item.target) : String(item);
            const tag = isPlainObj(item) && item.tag != null ? String(item.tag) : (sc.rejectTag || null);
            if (id) stateOps.push({ t: t0, partId: id, state: 'rejected', tag });
          }
        }
        if (sc.chosen) {
          for (const id of toList(sc.chosen)) {
            stateOps.push({ t: t0, partId: id, state: 'chosen' });
          }
        }
        if (sc.settled) {
          for (const id of toList(sc.settled)) {
            stateOps.push({ t: t0, partId: id, state: 'settled' });
          }
        }

        // 3. Attention focus & release (supports focus and spotlight shorthand)
        const spObj = isPlainObj(sc.spotlight) ? sc.spotlight : null;
        const rawFocusSpec = sc.focus !== undefined
          ? sc.focus
          : (spObj ? (spObj.targets !== undefined ? spObj.targets : (spObj.focus !== undefined ? spObj.focus : spObj.target)) : sc.spotlight);
        const isRelease = sc.release === true
          || (spObj && spObj.release === true)
          || sc.spotlight === false
          || rawFocusSpec === '*'
          || (Array.isArray(rawFocusSpec) && rawFocusSpec.length === 0);
        const effSpotDim = sc.spotDim != null ? Number(sc.spotDim) : (spObj && (spObj.dim != null || spObj.spotDim != null) ? Number(spObj.spotDim != null ? spObj.spotDim : spObj.dim) : null);
        const effGlowTok = sc.c || (spObj && (spObj.c || spObj.glow)) || 'c3';
        const effGlowClass = sc.glowClass || (spObj && spObj.glowClass) || null;
        let resolvedFocusTargets = [];
        if (isRelease) {
          focusOps.push({
            t: t0,
            sceneId: bt.sceneId || '_default',
            targets: [],
            glowClass: null,
            glowTok: effGlowTok,
            release: true,
            spotDim: effSpotDim,
          });
        } else if (rawFocusSpec != null) {
          resolvedFocusTargets = toList(rawFocusSpec);
          focusOps.push({
            t: t0,
            sceneId: bt.sceneId || '_default',
            targets: resolvedFocusTargets,
            glowClass: effGlowClass,
            glowTok: effGlowTok,
            release: false,
            spotDim: effSpotDim,
          });
        }

        // 4. Camera moves (supports camera, cam, zoom, and spotlight.zoom; zoom:true targets first focused part; release returns A->B->A)
        let camSpec = sc.camera != null
          ? sc.camera
          : (sc.cam != null ? sc.cam : (sc.zoom != null ? sc.zoom : (spObj ? (spObj.camera != null ? spObj.camera : (spObj.cam != null ? spObj.cam : spObj.zoom)) : null)));
        if (camSpec === true) {
          const firstFocusPart = resolvedFocusTargets.map((ft) => parseFocusTarget(ft).partId).find(Boolean);
          camSpec = firstFocusPart || null;
        } else if (camSpec == null && isRelease && ev.order > 0 && activeCamTarget && activeCamFromSubCue) {
          camSpec = 'wide';
        }
        if (camSpec != null) {
          if (camSpec === 'wide' || camSpec === '*' || (isPlainObj(camSpec) && camSpec.wide)) {
            if (activeCamTarget) {
              const pullDur = Math.max(1.1, isPlainObj(camSpec) && camSpec.dur != null ? Number(camSpec.dur) : DEFAULTS.cameraDurSec);
              cameraOps.push({
                t0,
                t1: roundSec(Math.min(bt.end, t0 + pullDur)),
                from: activeCamTarget,
                to: null,
                isWide: true,
              });
              activeCamTarget = null;
              activeCamHoldAcross = false;
              activeCamFromSubCue = false;
            }
          } else {
            const cObj = typeof camSpec === 'string' ? { target: camSpec } : { ...camSpec, target: camSpec.target || camSpec.to };
            const isMacro = cObj.preset === 'macro' || Number(cObj.zoom || cObj.scale) >= 1.6;
            const cDur = cObj.dur != null ? Number(cObj.dur) : (isMacro ? DEFAULTS.macroDurSec : DEFAULTS.cameraDurSec);
            const cEnd = roundSec(Math.min(bt.end, t0 + Math.max(0.4, cDur)));
            cameraOps.push({
              t0,
              t1: cEnd,
              from: activeCamTarget,
              to: cObj,
              isWide: false,
              brackets: Boolean(cObj.brackets || isMacro),
            });
            keyframes.push({ t: roundSec(Math.min(bt.end, cEnd + 0.05)), beatId: bt.id, kind: 'camera-peak', target: cObj.target || null });
            activeCamTarget = cObj;
            activeCamHoldAcross = Boolean(cObj.holdAcrossBeats);
            activeCamFromSubCue = ev.order > 0;
            if (cObj.returnAt != null) {
              const retT = resolveSubCueTime(cObj.returnAt, bt, 0);
              const pullDur = Math.max(1.1, Number(cObj.returnDur || cDur));
              cameraOps.push({
                t0: retT,
                t1: roundSec(Math.min(bt.end, retT + pullDur)),
                from: cObj,
                to: null,
                isWide: true,
              });
              activeCamTarget = null;
              activeCamHoldAcross = false;
              activeCamFromSubCue = false;
            }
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
          cuePlans.push({ t0, t1: bt.end, plan, beatId: bt.id });
        }

        // 6. Explicit think / predict subCue
        if (sc.think) {
          const th = isPlainObj(sc.think) ? sc.think : { prompt: String(sc.think) };
          const tEnd = sc.until != null ? resolveSubCueTime(sc.until, bt, 0) : bt.end;
          thinkOps.push({
            t0,
            t1: Math.max(t0 + 0.2, tEnd),
            prompt: th.prompt || th.q || 'What happens next?',
            target: th.target || null,
            box: th.box || null,
            dim: th.dim != null ? Number(th.dim) : DEFAULTS.ponderDim,
            badgeC: th.badgeC || 'c3',
          });
        }
      }

      // Beat-level think / predict stop (activates across post-voice hold when no explicit subCue.think already covers it)
      if (b.think || b.predict || b.stop) {
        const th = isPlainObj(b.think) ? b.think : (isPlainObj(b.predict) ? b.predict : {});
        const t0 = bt.voiceEnd;
        const t1 = bt.end;
        const already = thinkOps.some((x) => x.t0 <= t0 + 0.05 && x.t1 >= t1 - 0.05);
        if (!already && t1 > t0 + 0.1) {
          thinkOps.push({
            t0,
            t1,
            prompt: th.prompt || th.q || (typeof b.think === 'string' ? b.think : 'Predict what happens next.'),
            target: th.target || null,
            box: th.box || null,
            dim: th.dim != null ? Number(th.dim) : DEFAULTS.ponderDim,
            badgeC: th.badgeC || 'c3',
          });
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
        });
        activeCamTarget = null;
      }
    }

    for (const pid of Object.keys(partOps)) {
      partOps[pid].sort((a, b) => a.t0 - b.t0);
    }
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
    stateOps.sort((a, b) => a.t - b.t);
    cameraOps.sort((a, b) => a.t0 - b.t0);
    thinkOps.sort((a, b) => a.t0 - b.t0);
    cutawayOps.sort((a, b) => a.t0 - b.t0);
    contrastOps.sort((a, b) => a.t0 - b.t0);
    splitOps.sort((a, b) => a.t0 - b.t0);
    for (const ops of Object.values(partOps)) {
      ops.sort((a, b) => a.t0 - b.t0);
    }

    return { partOps, focusOps, focusRanksByScene, stateOps, cameraOps, thinkOps, cutawayOps, contrastOps, splitOps, landmarks, cuePlans };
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

  function evalPartVisibility(partId, ops, t, anchors, initiallyVisible) {
    let visible = Boolean(initiallyVisible);
    let a = visible ? 1 : 0;
    let dx = 0;
    let dy = 0;
    let docked = false;
    let dockCfg = null;
    let retired = false;
    let retireP = 0;
    let enterP = visible ? 1 : 0;
    let enteredAt = initiallyVisible ? 0 : null;
    let nextRetireAt = null;

    if (ops && ops.length) {
      // Evaluate chronologically so back-and-forth show <-> retire switches stay continuous with zero flicker or snap.
      const dir = nearestPlateEdgeVector(anchors[partId]);
      let curVis = Boolean(initiallyVisible);
      let curA = curVis ? 1 : 0;
      let curDx = 0;
      let curDy = 0;
      let curDock = false;
      let curDockCfg = null;
      let curRetired = false;
      let curRetireP = 0;
      let curEnterP = curVis ? 1 : 0;
      let enteredOpIdx = -1;

      const evalOpAt = (op, startA, startDx, startDy, atT) => {
        if (op.type === 'retire') {
          const span = Math.max(0, op.t1 - op.t0);
          if (span <= 1e-4 || atT >= op.t1) {
            return { vis: false, a: 0, dx: 0, dy: 0, retired: true, retireP: 1, enterP: 0 };
          }
          const p = clamp((atT - op.t0) / span, 0, 1);
          const u = easeIo(p);
          const drift = op.drift || DEFAULTS.retireDriftPx;
          return {
            vis: true,
            a: mix(startA, 0, u),
            dx: mix(startDx, dir[0] * drift, u),
            dy: mix(startDy, dir[1] * drift, u),
            retired: false,
            retireP: p,
            enterP: 0,
          };
        }
        const span = Math.max(0, op.t1 - op.t0);
        if (span <= 1e-4 || atT >= op.t1) {
          return { vis: true, a: 1, dx: 0, dy: 0, retired: false, retireP: 0, enterP: 1 };
        }
        const p = clamp((atT - op.t0) / span, 0, 1);
        const u = span >= 0.7 ? easeIo(p) : easeOut(p);
        return {
          vis: true,
          a: mix(startA, 1, u),
          dx: mix(startDx, 0, u),
          dy: mix(startDy, 0, u),
          retired: false,
          retireP: 0,
          enterP: u,
        };
      };

      for (let i = 0; i < ops.length; i++) {
        const op = ops[i];
        if (op.t0 > t + 1e-6) break;
        if (op.type === 'show' || op.type === 'enter' || op.type === 'reveal' || op.type === 'replace') {
          enteredAt = op.t0;
          enteredOpIdx = i;
        } else if (op.type === 'dock' && enteredAt == null) {
          enteredAt = op.t0;
          enteredOpIdx = i;
        }
        const nextOp = ops[i + 1];
        const segEnd = (nextOp && nextOp.t0 <= t + 1e-6) ? nextOp.t0 : t;
        const st = evalOpAt(op, curA, curDx, curDy, segEnd);
        curVis = st.vis;
        curA = st.a;
        curDx = st.dx;
        curDy = st.dy;
        curRetired = st.retired;
        curRetireP = st.retireP;
        curEnterP = st.enterP;
        if (op.type === 'dock') {
          curDock = true;
          curDockCfg = op.dockCfg;
        } else {
          curDock = false;
          curDockCfg = null;
        }
      }

      if (enteredAt != null) {
        for (let j = enteredOpIdx + 1; j < ops.length; j++) {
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
      docked = curDock;
      dockCfg = curDockCfg;
      retired = curRetired;
      retireP = curRetireP;
      enterP = curEnterP;
    }

    return { visible, a, dx, dy, docked, dockCfg, retired, retireP, enterP, enteredAt, nextRetireAt };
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

  function evalAttentionAt(focusOps, t, dark) {
    const empty = {
      liveByPart: null,
      subWeightsByPart: {},
      tagWeights: {},
      hasSubTargets: false,
      spotlightActive: false,
      dimOthers: 1,
      activeFocusIds: [],
      glowClass: null,
      glowTok: 'c3',
      spotDim: null,
    };
    if (!focusOps.length) return empty;

    let curIdx = -1;
    for (let i = 0; i < focusOps.length; i++) {
      if (focusOps[i].t <= t + 1e-6) curIdx = i;
      else break;
    }
    if (curIdx < 0) return empty;

    const cur = focusOps[curIdx];
    const prev = curIdx > 0 ? focusOps[curIdx - 1] : null;
    const dimTarget = cur.spotDim != null ? cur.spotDim : focusDimFor(dark);
    const dimDur = focusFadeSec();

    const evalDimSeq = (endIdx, evalTime) => {
      let d = 1;
      for (let i = 0; i <= endIdx; i++) {
        const op = focusOps[i];
        const nextT = i === endIdx ? evalTime : focusOps[i + 1].t;
        if (op.release) {
          const pRel = clamp((nextT - op.t) / DEFAULTS.releaseRampSec, 0, 1);
          d = mix(d, 1, easeIo(pRel));
        } else {
          const targetD = op.spotDim != null ? op.spotDim : focusDimFor(dark);
          const pDim = clamp((nextT - op.t) / dimDur, 0, 1);
          d = mix(d, targetD, smoothstep01(pDim));
        }
      }
      return d;
    };

    const firstActiveTime = (opIdx, targetId) => {
      let t0 = focusOps[opIdx].t;
      for (let k = opIdx - 1; k >= 0; k--) {
        const op = focusOps[k];
        if (!op || op.release || !Array.isArray(op.targets) || !op.targets.includes(targetId)) break;
        t0 = op.t;
      }
      return t0;
    };

    const liveMap = new Map();
    const subWeightsByPart = {};
    const tagWeights = {};
    let hasSubTargets = false;

    const addTarget = (rawTarget, w) => {
      if (!(w > 0.002)) return;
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

    if (cur.release) {
      // Release all parts smoothly back to 1.0 over 0.8 s io, fading prior glow over 0.4 s out
      const pFade = clamp((t - cur.t) / DEFAULTS.glowRampSec, 0, 1);
      const fadePrev = 1 - easeOut(pFade);
      const dimOthers = evalDimSeq(curIdx, t);
      if (prev && !prev.release && fadePrev > 0.002) {
        for (const id of prev.targets) {
          const prevW = easeOut(clamp((cur.t - firstActiveTime(curIdx - 1, id)) / DEFAULTS.glowRampSec, 0, 1));
          addTarget(id, prevW * fadePrev);
        }
      }
      return {
        liveByPart: liveMap,
        subWeightsByPart,
        tagWeights,
        hasSubTargets,
        spotlightActive: dimOthers < 0.995 || liveMap.size > 0 || hasSubTargets,
        dimOthers,
        activeFocusIds: [],
        glowClass: null,
        glowTok: cur.glowTok || 'c3',
        spotDim: cur.spotDim,
      };
    }

    const pDim = clamp((t - cur.t) / dimDur, 0, 1);
    const uDim = smoothstep01(pDim);

    const curSet = new Set(cur.targets);
    for (const id of cur.targets) {
      const tStart = firstActiveTime(curIdx, id);
      const pGlow = clamp((t - tStart) / DEFAULTS.glowRampSec, 0, 1);
      addTarget(id, easeOut(pGlow));
    }
    if (prev && !prev.release) {
      // Smooth hand-off: previous targets that leave focus fade out over 0.4 s; continuing targets stay live.
      const pPrevFade = clamp((t - cur.t) / DEFAULTS.glowRampSec, 0, 1);
      const prevFactor = 1 - easeOut(pPrevFade);
      if (prevFactor > 0.002) {
        for (const id of prev.targets) {
          if (curSet.has(id)) continue;
          const prevW = easeOut(clamp((cur.t - firstActiveTime(curIdx - 1, id)) / DEFAULTS.glowRampSec, 0, 1));
          addTarget(id, prevW * prevFactor);
        }
      }
    }

    // Compute exact current dim level before cur.t so consecutive cues never snap opacity mid-ramp
    const startDim = curIdx > 0 ? evalDimSeq(curIdx - 1, cur.t) : 1;
    const dimOthers = mix(startDim, dimTarget, uDim);

    return {
      liveByPart: liveMap,
      subWeightsByPart,
      tagWeights,
      hasSubTargets,
      spotlightActive: cur.targets.length > 0,
      dimOthers,
      activeFocusIds: cur.targets.slice(),
      glowClass: cur.glowClass,
      glowTok: cur.glowTok || 'c3',
      spotDim: cur.spotDim,
    };
  }

  function resolveCameraSpec(camSpec, anchors) {
    if (!camSpec) return { x: 0, y: 0, scale: 1, cx: STAGE_W * 0.5, cy: STAGE_H * 0.5, active: false, target: null };
    const rawId = camSpec.target || camSpec.to || null;
    const tId = rawId && anchors[rawId]
      ? rawId
      : (rawId && String(rawId).indexOf(':') > 0 ? String(rawId).split(':')[0] : rawId);
    const box = camSpec.box || (tId ? anchors[tId] : null);
    if (!box || !(box.w > 0 && box.h > 0)) {
      return { x: 0, y: 0, scale: 1, cx: STAGE_W * 0.5, cy: STAGE_H * 0.5, active: false, target: tId };
    }
    if (Ink.cue && typeof Ink.cue.cameraForBox === 'function') {
      const cam = Ink.cue.cameraForBox(box, camSpec);
      return Object.assign({}, cam, { target: tId, box });
    }
    return { x: 0, y: 0, scale: 1, cx: STAGE_W * 0.5, cy: STAGE_H * 0.5, active: false, target: tId, box };
  }

  function evalCameraAt(cameraOps, t, anchors) {
    const wide = { x: 0, y: 0, scale: 1, cx: STAGE_W * 0.5, cy: STAGE_H * 0.5, active: false, target: null };
    if (!cameraOps.length) return { cam: wide, zoomCam: null, camP: 0, brackets: 0, target: null };

    const lerpPose = (a, b, u, box) => {
      if (Ink.cue && typeof Ink.cue.lerpCamera === 'function') {
        return Ink.cue.lerpCamera(a, b, u, { box });
      }
      const sc = mix(a.scale || 1, b.scale || 1, u);
      const cx = mix(a.cx || STAGE_W * 0.5, b.cx || STAGE_W * 0.5, u);
      const cy = mix(a.cy || STAGE_H * 0.5, b.cy || STAGE_H * 0.5, u);
      return { x: STAGE_W * 0.5 - cx * sc, y: STAGE_H * 0.5 - cy * sc, scale: sc, cx, cy, active: sc > 1.0001 };
    };

    let curPose = wide;
    let lastOp = null;
    let lastRawP = 0;
    let lastTo = wide;
    let lastFrom = wide;
    for (let i = 0; i < cameraOps.length; i++) {
      const op = cameraOps[i];
      if (op.t0 > t + 1e-6) break;
      const nextOp = cameraOps[i + 1];
      const segEnd = (nextOp && nextOp.t0 <= t + 1e-6) ? nextOp.t0 : t;
      const fromCam = i === 0 ? resolveCameraSpec(op.from, anchors) : curPose;
      const toCam = resolveCameraSpec(op.to, anchors);
      const span = Math.max(1e-4, op.t1 - op.t0);
      const rawP = clamp((segEnd - op.t0) / span, 0, 1);
      const u = easeIo(rawP);
      curPose = lerpPose(fromCam, toCam, u, op.isWide ? fromCam.box : toCam.box);
      curPose.box = op.isWide ? (rawP < 1 ? fromCam.box : null) : toCam.box;
      lastOp = op;
      lastRawP = rawP;
      lastFrom = fromCam;
      lastTo = toCam;
    }
    if (!lastOp) return { cam: wide, zoomCam: null, camP: 0, brackets: 0, target: null };

    const activeTarget = lastOp.isWide ? (lastRawP < 1 ? lastFrom.target : null) : lastTo.target;
    curPose.target = activeTarget;
    const zoomCam = lastOp.isWide ? (lastRawP < 1 ? lastFrom : null) : lastTo;
    const camP = lastOp.isWide ? (1 - lastRawP) : lastRawP;
    const brackets = lastOp.brackets ? easeIo(lastRawP) : 0;
    return { cam: curPose, zoomCam, camP, brackets, target: activeTarget };
  }

  function evalPartSemanticStates(stateOps, t) {
    const out = {};
    for (let i = 0; i < stateOps.length; i++) {
      const op = stateOps[i];
      if (op.t > t + 1e-6) break;
      out[op.partId] = { state: op.state, tag: op.tag || null, t: op.t };
    }
    return out;
  }

  function evalThinkAt(thinkOps, t) {
    for (let i = 0; i < thinkOps.length; i++) {
      const th = thinkOps[i];
      if (t >= th.t0 && t <= th.t1) {
        const p = clamp((t - th.t0) / Math.min(0.9, Math.max(0.25, th.t1 - th.t0)), 0, 1);
        return { active: true, p, op: th };
      }
    }
    return { active: false, p: 0, op: null };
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

  function evaluateFrame(timeline, t, assets, dark, numbers) {
    const tt = clamp(Number(t) || 0, 0, timeline.dur);
    const beat = findBeatAt(timeline.beats, tt);
    const timing = evalBeatTiming(timeline, tt, beat);
    const att = evalAttentionAt(timeline.focusOps, tt, dark);
    const beatSceneId = (beat && beat.sceneId) || (timeline.sceneRanges && timeline.sceneRanges[0] && timeline.sceneRanges[0].id) || '_default';
    const sceneRanks = (timeline.focusRanksByScene && timeline.focusRanksByScene[beatSceneId]) || {};
    const camInfo = evalCameraAt(timeline.cameraOps, tt, assets.anchors);
    const semStates = evalPartSemanticStates(timeline.stateOps, tt);
    const thinkInfo = evalThinkAt(timeline.thinkOps, tt);

    const partIds = assets.order.slice();
    for (const id of Object.keys(timeline.partOps)) {
      if (!partIds.includes(id)) partIds.push(id);
    }

    const partStates = {};
    for (const id of partIds) {
      const def = assets.parts[id];
      const defObj = isPlainObj(def) ? def : {};
      const ops = timeline.partOps[id] || [];
      const initVis = Boolean(defObj.initiallyVisible) || (ops.length === 0 && Boolean(def));
      const vis = evalPartVisibility(id, ops, tt, assets.anchors, initVis);
      const enteredAt = vis.enteredAt;
      const nextRetireAt = vis.nextRetireAt;
      const age = enteredAt != null ? Math.max(0, tt - enteredAt) : 0;
      let prog = 0;
      if (enteredAt != null) {
        const winEnd = nextRetireAt != null ? nextRetireAt : (beat ? beat.voiceEnd : timeline.dur);
        const span = winEnd - enteredAt;
        prog = span > 1e-4 ? clamp((tt - enteredAt) / span, 0, 1) : timing.beatP;
      }
      const sem = semStates[id] || null;
      const semState = sem ? sem.state : null;
      const isLandmark = Boolean(defObj.landmark) || timeline.landmarks.has(id);

      let live = 0;
      let hasLiveChild = false;
      let focusDim = 1;
      const partSubWeights = att.subWeightsByPart ? att.subWeightsByPart[id] : null;
      const hasTagsActive = Boolean(att.tagWeights && Object.keys(att.tagWeights).length > 0);
      const focusWeights = Object.assign({}, att.tagWeights || {}, partSubWeights || {});
      const focusKeys = Object.keys(focusWeights).filter((k) => focusWeights[k] > 0.05);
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

      const wholeFocused = live > 0.05 && !hasPartSub;
      const hasSubFocus = Boolean(att.spotlightActive && !wholeFocused && !isLandmark && !vis.docked && (hasPartSub || hasTagsActive));

      if (att.spotlightActive && !hasSubFocus) {
        const activeBaseIds = att.activeFocusIds.map((ft) => parseFocusTarget(ft).partId).filter(Boolean);
        if (!hasLiveChild && !isLandmark && !vis.docked && !isAncestor(id, activeBaseIds)) {
          focusDim = mix(att.dimOthers, 1, clamp(live, 0, 1));
        }
      }
      if (hasSubFocus) {
        live = Math.max(live, subMaxLive);
      }

      if (semState === 'chosen') {
        live = Math.max(live, 1);
        focusDim = 1;
      }

      let stateName = semState || (vis.retired ? 'retired' : vis.docked ? 'docked' : (live > 0.05 || hasSubFocus) ? 'live' : focusDim < 0.99 ? 'context' : 'settled');
      let stateAlpha = 1;
      if (semState === 'unknown') {
        stateAlpha = dark ? 0.50 : 0.45;
      } else if (semState === 'rejected') {
        // HTML KaTeX rejected items already apply 0.70 on .katex (keeping .ink-math-strike at 1.0);
        // keep wrapper at 1.0 so opacity never double-multiplies to 0.49; SVG rejected digits stay at 0.74 (>= 0.70).
        stateAlpha = defObj.math ? 1.0 : 0.74;
      }

      const rawBox = assets.anchors[id] || null;
      let offAlpha = 1;
      if (vis.visible && rawBox && camInfo.zoomCam && camInfo.zoomCam.active && !isLandmark && id !== camInfo.target && !isDescendant(id, [camInfo.target])) {
        if (Ink.cue && typeof Ink.cue.offFrameAlpha === 'function') {
          offAlpha = Ink.cue.offFrameAlpha(rawBox, camInfo.zoomCam, camInfo.camP, { landmark: isLandmark });
        }
      }

      const thinkDim = thinkInfo.active ? thinkInfo.op.dim : 1;
      const isSemDim = semState === 'rejected' || semState === 'unknown';
      const baseA = vis.visible
        ? clamp(vis.a * (isSemDim ? stateAlpha : 1) * offAlpha * (live > 0 ? 1 : thinkDim), 0, 1)
        : 0;
      const effA = vis.visible
        ? clamp(baseA * (isSemDim ? 1 : focusDim), 0, 1)
        : 0;

      const dockBox = vis.docked ? defaultDockBox(vis.dockCfg && vis.dockCfg.corner, vis.dockCfg) : null;

      partStates[id] = {
        id,
        t: tt,
        age,
        prog,
        enteredAt,
        nextRetireAt,
        beatT: timing.beatT,
        beatDur: timing.beatDur,
        beatP: timing.beatP,
        speechP: timing.speechP,
        clauseIdx: timing.clauseIdx,
        clauseP: timing.clauseP,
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
        live: clamp(live, 0, 1),
        hasLiveChild,
        dx: vis.dx,
        dy: vis.dy,
        enterP: vis.enterP,
        retireP: vis.retireP,
        offFrameA: offAlpha,
        state: stateName,
        unknown: semState === 'unknown',
        rejected: semState === 'rejected',
        rejectTag: sem && sem.tag ? interpolateString(sem.tag, numbers) : (defObj.rejectTag ? interpolateString(defObj.rejectTag, numbers) : null),
        rejectP: sem ? clamp((tt - sem.t) / 0.5, 0, 1) : 1,
        chosen: semState === 'chosen',
        glowClass: att.glowClass || defObj.glowClass || null,
        glowTok: semState === 'chosen' ? 'c3' : (defObj.glowTok || att.glowTok || 'c3'),
        box: rawBox,
        anchorBox: rawBox,
        landmark: isLandmark,
        spotlightActive: Boolean(att.spotlightActive),
        hasSubFocus,
        focusWeights,
        focusKeys,
        focusRank: sceneRanks[id] != null ? sceneRanks[id] : (sceneRanks['@' + id] != null ? sceneRanks['@' + id] : null),
        focusRanks: sceneRanks,
        dimFloor: att.dimOthers,
      };
    }

    // Active anchor box for mobile Expand figure centering
    let activeAnchorBox = null;
    if (att.activeFocusIds.length) {
      activeAnchorBox = boxUnion(att.activeFocusIds.map((fid) => {
        if (assets.anchors[fid]) return assets.anchors[fid];
        const base = parseFocusTarget(fid).partId;
        return base ? assets.anchors[base] : null;
      }).filter(Boolean));
    }
    if (!activeAnchorBox && camInfo.target && assets.anchors[camInfo.target]) {
      activeAnchorBox = assets.anchors[camInfo.target];
    }
    if (!activeAnchorBox && beat && beat.beat && Array.isArray(beat.beat.shows) && beat.beat.shows.length) {
      const shTargets = beat.beat.shows.map((s) => s && assets.anchors[s.target]).filter(Boolean);
      activeAnchorBox = boxUnion(shTargets);
    }
    if (!activeAnchorBox) {
      const visBoxes = partIds
        .map((id) => (partStates[id] && partStates[id].visible ? (partStates[id].dockBox || partStates[id].box) : null))
        .filter(Boolean);
      activeAnchorBox = boxUnion(visBoxes);
    }
    if (!activeAnchorBox) {
      activeAnchorBox = { x: SAFE.x0, y: SAFE.y0, w: SAFE.x1 - SAFE.x0, h: SAFE.y1 - SAFE.y0 };
    }

    // Active Ink.cue overlay plans at time tt
    const activeCuePlans = [];
    for (const cp of timeline.cuePlans) {
      if (tt >= cp.t0 - 1e-4 && tt <= cp.t1 + 1e-4) {
        activeCuePlans.push({ plan: cp.plan, localT: tt - cp.t0 });
      }
    }

    const activeCutaway = (timeline.cutawayOps || []).find((op) => tt >= op.t0 - 1e-4 && tt <= op.t1 + 1e-4) || null;
    const activeContrast = (timeline.contrastOps || []).find((op) => tt >= op.t0 - 1e-4 && tt <= op.t1 + 1e-4) || null;
    const activeSplit = (timeline.splitOps || []).find((op) => tt >= op.t0 - 1e-4 && tt <= op.t1 + 1e-4) || null;

    return {
      t: tt,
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
      spotlightActive: Boolean(att.spotlightActive),
      hasSubTargets: Boolean(att.hasSubTargets),
      tagWeights: att.tagWeights || {},
      dimOthers: att.dimOthers,
      activeFocusIds: att.activeFocusIds,
      focusRanks: sceneRanks,
      activeAnchorBox,
      activeCuePlans,
      spotDim: att.spotDim,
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
    const tt = clamp(Number(t) || 0, 0, timeline.dur);
    const curBeat = findBeatAt(timeline.beats, tt);
    const preTiming = evalBeatTiming(timeline, tt, curBeat);
    const sceneId = (curBeat && curBeat.sceneId) || o.sceneId || null;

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

    const frame = evaluateFrame(timeline, t, assets, dark, numbers);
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

    const bindFocusHelpers = (pState) => {
      const pid = pState.id;
      const baseLive = typeof pState.live === 'number' ? pState.live : 0;
      const weights = pState.focusWeights || {};
      const focusRanks = frame.focusRanks || {};
      const partRank = pState.focusRank != null ? pState.focusRank : (focusRanks[pid] != null ? focusRanks[pid] : (focusRanks['@' + pid] != null ? focusRanks['@' + pid] : null));
      const floor = frame.spotDim != null ? clamp(Number(frame.spotDim), 0, 1) : focusDimFor(dark);
      const dimVal = pState.spotlightActive ? clamp(frame.dimOthers != null ? frame.dimOthers : floor, 0, 1) : floor;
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
        if (key == null || key === '') return baseLive;
        if (!pState.hasSubFocus) return baseLive;
        return matchSubWeight(normalizeKey(key), weights);
      };
      const isFocusedFn = (key) => liveFn(key) > 0.05;
      const dimFactorFn = (key) => {
        if (!pState.spotlightActive) return 1;
        const lv = liveFn(key);
        if (!pState.hasSubFocus && baseLive > 0.05) return 1;
        return mix(dimVal, 1, clamp(lv, 0, 1));
      };
      const alphaFn = (_key, baseA = 1) => (baseA == null ? 1 : Number(baseA));
      const dimFn = (key, baseA = 1) => alphaFn(key, baseA);
      const spotFn = (key, opts) => {
        const o2 = opts || {};
        const baseA = o2.a != null ? Number(o2.a) : 1;
        const nks = normalizeKey(key);
        const firstK = Array.isArray(nks) ? String(nks[0] || '') : String(nks || '');
        const fg = firstK ? `${pid}:${firstK}` : pid;
        const rk = resolveKeyRank(key);
        if (!pState.hasSubFocus) {
          return { ...o2, live: baseLive, a: baseA, _focusGroup: fg, _focusRank: rk };
        }
        const lv = liveFn(key);
        return { ...o2, live: lv, a: baseA, dimExempt: false, _spotDimmed: Boolean(pState.spotlightActive && lv <= 0.05), _focusGroup: fg, _focusRank: rk };
      };
      const mathSpotFn = (opts) => ({
        ...(opts || {}),
        focusWeights: weights,
        focusRanks,
        spotlightActive: pState.spotlightActive,
        dimExempt: pState.hasSubFocus ? false : undefined,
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
    };

    const withPartTransform = (pState, fn) => {
      const helpers = bindFocusHelpers(pState);
      pState.spot = helpers.spot;
      pState.mathSpot = helpers.mathSpot;
      pState.isFocused = helpers.isFocused;
      pState.alpha = helpers.alpha;
      pState.subLive = helpers.live;
      pState.subDim = helpers.dim;
      pState.dimFactor = helpers.dimFactor;
      const partCtx = { ...ctx, ...helpers };
      const prevCtx = S ? S._partFocusCtx : null;
      if (S) S._partFocusCtx = helpers;
      try {
        if (typeof S.g === 'function') {
          const isExemptPart = Boolean(pState.landmark || pState.docked);
          const useSubDim = Boolean(pState.hasSubFocus && !pState.landmark && !pState.docked);
          const partDim = (isExemptPart || useSubDim || pState.rejected || pState.unknown) ? 1 : clamp(pState.dim, 0, 1);
          const drawState = Object.assign({}, pState, { a: 1, effA: 1, partEffA: pState.effA });
          S.g({
            dim: isExemptPart ? false : (useSubDim ? true : undefined),
            dimMultiplier: (!isExemptPart && !useSubDim) ? partDim : undefined,
            live: useSubDim ? 0 : undefined,
            spotDimmed: Boolean(partDim < 0.99 || pState.unknown),
            _focusGroup: pState.id,
            _focusRank: helpers.focusRank,
            a: pState.baseA,
            x: pState.dx || 0,
            y: pState.dy || 0,
          }, () => fn(partCtx, drawState));
        } else {
          fn(partCtx, pState);
        }
      } finally {
        if (S) S._partFocusCtx = prevCtx;
      }
    };

    withCam(S, frame.cam, () => {
      // Layer 1: base (plot stocks & background plates)
      for (const { pState, defObj } of visibleParts) {
        if (pState.docked) continue;
        if (defObj.plotBox || (defObj.layers && typeof defObj.layers.base === 'function')) {
          withPartTransform(pState, (partCtx, drawState) => {
            if (defObj.plotBox && typeof S.plotBox === 'function') {
              const pb = defObj.plotBox;
              S.plotBox(pb.x, pb.y, pb.w, pb.h, Object.assign({ a: pb.a != null ? pb.a : 1 }, pb, { live: 0, edges: false }));
            }
            if (defObj.layers && typeof defObj.layers.base === 'function') {
              defObj.layers.base(S, drawState, partCtx);
            }
          });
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
        withPartTransform(pState, (partCtx, drawState) => {
          if (pState.docked) {
            if (typeof defObj.drawDock === 'function') {
              defObj.drawDock(S, pState.dockBox, drawState, partCtx);
            } else {
              drawDockChipDefault(S, pState.dockBox, pState, defObj, numbers);
            }
            return;
          }
          if (typeof def === 'function') {
            def(S, drawState, partCtx);
          } else {
            if (defObj.layers && typeof defObj.layers.content === 'function') {
              defObj.layers.content(S, drawState, partCtx);
            }
            if (typeof defObj.draw === 'function') {
              defObj.draw(S, drawState, partCtx);
            }
            if (defObj.focusNum && (typeof S.focusNum === 'function' || typeof S.num === 'function')) {
              const fn = isPlainObj(defObj.focusNum) ? defObj.focusNum : { value: defObj.focusNum };
              const rawVal = typeof fn.value === 'string' ? interpolateString(fn.value, numbers) : fn.value;
              const numVal = Number(rawVal);
              const fx = fn.x != null ? fn.x : (pState.box ? pState.box.x + pState.box.w * 0.5 : STAGE_W * 0.5);
              const fy = fn.y != null ? fn.y : (pState.box ? pState.box.y + pState.box.h * 0.5 : STAGE_H * 0.5);
              const drawFn = typeof S.focusNum === 'function' ? S.focusNum : S.num;
              const fnBaseA = fn.a != null ? fn.a : 1;
              const fnSpot = fn.focus ? partCtx.spot(fn.focus, { a: fnBaseA }) : null;
              const fnLive = fnSpot ? fnSpot.live : (pState.hasSubFocus ? 0 : (pState.live > 0.002 ? pState.live : (fn.live != null ? fn.live : 0)));
              drawFn.call(S, fx, fy, Number.isFinite(numVal) ? numVal : 0, Object.assign({}, fn, {
                live: fnLive,
                a: fnBaseA,
                ...(fnSpot ? { _focusGroup: fnSpot._focusGroup, _focusRank: fnSpot._focusRank, _spotDimmed: fnSpot._spotDimmed } : {}),
              }));
            }
            if (defObj.math && typeof S.math === 'function') {
              const m = defObj.math;
              const tex = interpolateString(String(m.tex != null ? m.tex : m), numbers);
              const mx = m.x != null ? m.x : (pState.box ? pState.box.x + pState.box.w * 0.5 : STAGE_W * 0.5);
              const my = m.y != null ? m.y : (pState.box ? pState.box.y + pState.box.h * 0.5 : STAGE_H * 0.5);
              const mBaseA = isPlainObj(m) && m.a != null ? m.a : 1;
              S.math(mx, my, tex, Object.assign({}, isPlainObj(m) ? m : {}, {
                id: pState.id,
                live: pState.hasSubFocus ? 0 : pState.live,
                rejected: pState.rejected || Boolean(m.rejected),
                rejectTok: 'c2',
                a: mBaseA,
              }));
            }
            if (defObj.label && typeof S.label === 'function') {
              const lb = defObj.label;
              const str = interpolateString(String(lb.text != null ? lb.text : lb), numbers);
              const lx = lb.x != null ? lb.x : (pState.box ? pState.box.x + pState.box.w * 0.5 : STAGE_W * 0.5);
              const ly = lb.y != null ? lb.y : (pState.box ? pState.box.y + pState.box.h * 0.5 : STAGE_H * 0.5);
              const lbBaseA = isPlainObj(lb) && lb.a != null ? lb.a : 1;
              const lbSpot = lb.focus ? partCtx.spot(lb.focus, { a: lbBaseA }) : null;
              const lbLive = lbSpot ? lbSpot.live : (pState.hasSubFocus ? 0 : pState.live);
              S.label(lx, ly, str, Object.assign({ font: 'labelVideo', c: 'mathInk', size: 48, preserveCase: true }, isPlainObj(lb) ? lb : {}, {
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
        });
      }

      // Layer 4: veil (optional spotDim paper veil + predict/ponder veil at 0.30)
      for (const { pState, defObj } of visibleParts) {
        if (defObj.layers && typeof defObj.layers.veil === 'function') {
          withPartTransform(pState, (_partCtx, drawState) => defObj.layers.veil(S, drawState, ctx));
        }
      }
      if (frame.think.active && Ink.fx && typeof Ink.fx.run === 'function') {
        const th = frame.think.op;
        const thBox = th.box || (th.target && assets.anchors[th.target]) || { x: SAFE.x0, y: SAFE.y0, w: SAFE.x1 - SAFE.x0, h: SAFE.y1 - SAFE.y0 };
        Ink.fx.run(S, 'ponder', { box: thBox, anchors: assets.anchors }, frame.think.p, {
          prompt: interpolateString(th.prompt, numbers),
          dim: th.dim,
          badgeC: th.badgeC,
        });
      }

      // Layer 5: over (active focusMark container keylines on non-text panels & non-cross Ink.cue overlays)
      for (const { pState, defObj } of visibleParts) {
        if (pState.docked) continue;
        const hasLayerOver = defObj.layers && typeof defObj.layers.over === 'function';
        const isTextOnly = Boolean(defObj.focusNum || defObj.label || defObj.tag || defObj.math);
        const wantsChosenKeyline = pState.chosen && pState.box && typeof S.rect === 'function' && !isTextOnly;
        if (hasLayerOver || wantsChosenKeyline) {
          withPartTransform(pState, (_partCtx, drawState) => {
            if (hasLayerOver) defObj.layers.over(S, drawState, ctx);
            if (wantsChosenKeyline) {
              const b = pState.box;
              S.rect(b.x - 4, b.y - 4, b.w + 8, b.h + 8, {
                c: 'c3', w: 3.5, fill: null, wobble: 0, reg: true, a: 1, r: 8,
              });
            }
          });
        }
      }
      for (const cp of frame.activeCuePlans) {
        if (Ink.cue && typeof Ink.cue.overlay === 'function') {
          const nonCrossCues = cp.plan.cues.filter((c) => c.verb !== 'cross');
          if (nonCrossCues.length) {
            Ink.cue.overlay(S, { cues: nonCrossCues }, cp.localT, assets.anchors, { dark, readouts: numbers });
          }
        }
      }

      // Layer 6: reject (ALWAYS strictly above knockouts and digits; Decision 4A >= 6 px c2 strike + c2 tag)
      for (const { pState, defObj } of visibleParts) {
        if (defObj.layers && typeof defObj.layers.reject === 'function') {
          withPartTransform(pState, (_partCtx, drawState) => defObj.layers.reject(S, drawState, ctx));
        }
        if (pState.rejected) {
          const strikeBox = defObj.strikeBox || pState.box;
          const strikeA = Math.max(0, Math.min(1, pState.rejectP * pState.effA));
          const isPureHtmlMath = Boolean(defObj.math && !defObj.draw && !(defObj.layers && defObj.layers.content) && !defObj.strikeSvg);
          if (strikeBox && strikeA > 0.01 && !isPureHtmlMath && Ink.cue && typeof Ink.cue.drawStrike === 'function') {
            Ink.cue.drawStrike(S, strikeBox, {
              c: 'c2',
              w: Math.max(6, Number(defObj.strikeW) || 6.5),
              p: pState.rejectP,
              a: strikeA,
            });
          }
          if (pState.rejectTag && strikeBox && strikeA > 0.01 && typeof S.tag === 'function') {
            S.g({ dim: false, a: strikeA }, () => {
              S.tag(strikeBox.x + strikeBox.w * 0.5, Math.max(SAFE.y0 + 36, strikeBox.y - 38), pState.rejectTag, {
                c: 'c2', size: 42, preserveCase: true, duotone: false,
              });
            });
          }
        }
      }
      for (const cp of frame.activeCuePlans) {
        if (Ink.cue && typeof Ink.cue.overlay === 'function') {
          const crossCues = cp.plan.cues.filter((c) => c.verb === 'cross');
          if (crossCues.length) {
            Ink.cue.overlay(S, { cues: crossCues }, cp.localT, assets.anchors, { dark, readouts: numbers });
          }
        }
      }
    });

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
        ? timeline.focusOps.filter((op) => op.t >= btCur.start - 1e-4 && op.t < btCur.end - 1e-4 && !op.release).length
        : 0;
      S._videoAttention = {
        beatId: btCur ? btCur.id : null,
        beatKind: btCur && btCur.beat ? (btCur.beat.kind || null) : null,
        clauseCount: btCur && Array.isArray(btCur.clauses) ? btCur.clauses.length : 1,
        clauseIdx: frame.clauseIdx,
        partCount: fgParts.length,
        activeParts: fgParts.map(({ id }) => id),
        focusTargets: Array.isArray(frame.activeFocusIds) ? frame.activeFocusIds.slice() : [],
        spotlightActive: Boolean(frame.spotlightActive),
        hasSubFocus: visibleParts.some(({ pState }) => Boolean(pState.hasSubFocus)),
        zoomActive: Boolean(frame.cam && Number(frame.cam.scale) > 1.05),
        camScale: frame.cam && frame.cam.scale ? Number(frame.cam.scale) : 1,
        beatFocusOpsCount,
        focusSignature: (frame.activeFocusIds || []).slice().sort().join(','),
      };
    }

    if (typeof onFrame === 'function') onFrame(frame);
    return frame;
  }

  // ---------- Ink.mount Wrapper for window.__ink.holds, keyframes & beats ----------
  function attachHoldsToGlobal(sceneDef) {
    if (typeof global === 'undefined' || !global.__ink || !sceneDef) return;
    const id = sceneDef.id;
    const holds = sceneDef.holds || (Ink._holds && Ink._holds[id]) || null;
    const keyframes = sceneDef.keyframes || (Ink._keyframes && Ink._keyframes[id]) || null;
    const beats = sceneDef.beats || (Ink._beats && Ink._beats[id]) || null;
    if (holds) global.__ink.holds = holds;
    if (keyframes) global.__ink.keyframes = keyframes;
    if (beats) global.__ink.beats = beats;
  }

  function ensureMountHook() {
    if (typeof Ink.mount !== 'function' || Ink.mount._videoWrapped) return;
    const origMount = Ink.mount;
    const wrappedMount = function (el, opts) {
      const o = opts || {};
      const ctrl = origMount.call(this, el, o);
      if (!o.skipGlobal && ctrl) {
        const sDef = typeof o.scene === 'string' ? Ink.scene(o.scene) : o.scene;
        attachHoldsToGlobal(sDef);
        if (typeof ctrl.set === 'function') {
          const origSet = ctrl.set;
          ctrl.set = function (patch) {
            origSet.call(this, patch);
            if (patch && patch.scene) {
              const nextDef = typeof patch.scene === 'string' ? Ink.scene(patch.scene) : patch.scene;
              attachHoldsToGlobal(nextDef);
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
    };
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
      dur: bt.dur,
      voiceStart: bt.voiceStart,
      voiceEnd: bt.voiceEnd,
      speechDur: roundSec(Math.max(0, bt.voiceEnd - bt.voiceStart)),
      pauses: (bt.pauses || []).map((p) => ({ start: p.start, end: p.end, sec: p.sec })),
      kind: bt.beat && bt.beat.kind ? bt.beat.kind : null,
      isSoloTitle: Boolean(bt.beat && (bt.beat.kind === 'title' || bt.beat.soloTitle)),
    }));

    sceneDef.holds = timeline.holds;
    sceneDef.keyframes = timeline.keyframes;
    sceneDef.beats = beatsMeta;
    Ink._holds = Ink._holds || {};
    Ink._holds[sceneId] = timeline.holds;
    Ink._keyframes = Ink._keyframes || {};
    Ink._keyframes[sceneId] = timeline.keyframes;
    Ink._beats = Ink._beats || {};
    Ink._beats[sceneId] = beatsMeta;
    Ink._meta = Ink._meta || {};
    Ink._meta[sceneId] = Object.assign({}, Ink._meta[sceneId] || {}, {
      id: sceneId,
      kind: 'video',
      comp: 'timed',
      dur: timeline.dur,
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
      holds: timeline.holds,
      keyframes: timeline.keyframes,
      beats: beatsMeta,
      getLastFrame() { return lastFrame; },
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
    if (st.paused && (move && move.hold || bt.pauses.length || bt.beat.think || bt.beat.predict)) {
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
    parsePauseSegments,
    stripPauseTags,
    draftBeatTiming,
    interpolateString,
    interpolateValue,
    compileTimeline,
    evaluateFrame,
    register,
    createClassAdapter,
  };
})(typeof window !== 'undefined' ? window : globalThis);
