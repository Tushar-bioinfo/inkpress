(function (global) {
  'use strict';

  // Ink.cue: 11-verb pure declarative SVG cue & animation engine (DESIGN.md §4 / §8).
  // Pure function of (plan, t) — zero CSS keyframes, zero hidden tween state, exact A -> B -> A parity.
  const Ink = (global.Ink = global.Ink || {});
  const clamp = Ink.clamp || ((v, lo, hi) => (v < lo ? lo : v > hi ? hi : v));
  const mix = Ink.mix || ((a, b, t) => a + (b - a) * t);

  const EASINGS = {
    io(p) {
      const t = clamp(p, 0, 1);
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    },
    out(p) {
      const t = clamp(p, 0, 1);
      return 1 - Math.pow(1 - t, 3);
    },
    smoothstep(p) {
      const t = clamp(p, 0, 1);
      return t * t * (3 - 2 * t);
    },
    back1(p) {
      const t = clamp(p, 0, 1);
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    },
  };

  function roseFocusDim() {
    return (Ink.riso && Ink.riso.ROSE_FOCUS && Ink.riso.ROSE_FOCUS.dim != null) ? Ink.riso.ROSE_FOCUS.dim : 0.20;
  }
  function roseFocusFadeSec() {
    return (Ink.riso && Ink.riso.ROSE_FOCUS && Ink.riso.ROSE_FOCUS.fadeSec != null) ? Ink.riso.ROSE_FOCUS.fadeSec : 2.1;
  }
  const FOCUS_DIM = Object.freeze({
    get rose() { return roseFocusDim(); },
    night: 0.42,
    spotlight: 0.45,
    ponder: 0.30,
    get rampDur() { return roseFocusFadeSec(); },
    rampEase: 'smoothstep',
  });

  function focusDimFor(dark) {
    return dark ? FOCUS_DIM.night : roseFocusDim();
  }

  const VERB_SPECS = {
    appear:    { dur: 0.4, ease: 'out',   focus: false, moving: true,  overlay: false, kinds: ['draw', 'pop', 'grow', 'wipe'] },
    disappear: { dur: 0.4, ease: 'io',    focus: false, moving: true,  overlay: false, kinds: ['undraw', 'shrink', 'fade'] },
    fade:      { dur: 0.6, ease: 'io',    focus: false, moving: true,  overlay: false },
    scale:     { dur: 0.7, ease: 'io',    focus: false, moving: true,  overlay: false },
    glow:      { dur: 0.4, ease: 'out',   focus: true,  moving: false, overlay: true },
    spotlight: { dur: 0.7, ease: 'io',    focus: true,  moving: true,  overlay: true },
    focus:     { get dur() { return roseFocusFadeSec(); }, ease: FOCUS_DIM.rampEase, focus: true, moving: false, overlay: false },
    camera:    { dur: 1.3, ease: 'io',    focus: false, moving: true,  overlay: false },
    fx:        { dur: 0.9, ease: 'io',    focus: false, moving: true,  overlay: true },
    mark:      { dur: 0.5, ease: 'out',   focus: true,  moving: true,  overlay: true,  kinds: ['corners', 'circle', 'underline', 'bracket', 'box', 'highlight', 'tick'] },
    annotate:  { dur: 0.6, ease: 'out',   focus: false, moving: true,  overlay: true },
    cross:     { dur: 0.5, ease: 'out',   focus: false, moving: true,  overlay: true,  kinds: ['strike', 'x', 'hatch'] },
    travel:    { dur: 1.4, ease: 'io',    focus: false, moving: true,  overlay: true },
    morph:     { dur: 0.9, ease: 'io',    focus: false, moving: true,  overlay: true },
  };

  function isNumericLiteralCarry(val) {
    if (typeof val === 'number') return true;
    if (typeof val !== 'string') return false;
    let s = val.trim();
    if (!s) return false;
    s = s.replace(/^\u2212/, '-');
    if (s.endsWith('%')) s = s.slice(0, -1).trim();
    if (!s) return false;
    return Number.isFinite(Number(s));
  }

  function isPlainObj(v) {
    return Boolean(v && typeof v === 'object' && !Array.isArray(v));
  }

  function parseRelTime(spec, refTime) {
    if (spec == null) return refTime;
    if (typeof spec === 'number' && Number.isFinite(spec)) return spec;
    if (typeof spec === 'string') {
      const m = /^([+-])\s*([\d.]+)$/.exec(spec.trim());
      if (m) return refTime + (m[1] === '-' ? -1 : 1) * Number(m[2]);
      const n = Number(spec);
      if (Number.isFinite(n)) return n;
    }
    throw new Error(`Ink.cue: invalid time specification ${JSON.stringify(spec)}`);
  }

  function normalizeCue(raw, idx) {
    if (!Array.isArray(raw) || raw.length < 2) {
      throw new Error(`Ink.cue[${idx}]: expected [verb, target, ...args]`);
    }
    const verb = String(raw[0]);
    const spec = VERB_SPECS[verb];
    if (!spec) throw new Error(`Ink.cue[${idx}]: unknown verb "${verb}"`);

    const last = raw[raw.length - 1];
    const hasTrailingOpts = raw.length >= 3 && isPlainObj(last);
    const opts = hasTrailingOpts ? Object.assign({}, last) : {};
    const posEnd = hasTrailingOpts ? raw.length - 1 : raw.length;

    let target = String(raw[1]);
    let to = opts.to ? String(opts.to) : null;
    let kind = opts.kind || opts.how || null;
    let label = opts.label != null ? opts.label : null;
    let k = opts.k != null ? Number(opts.k) : null;

    if (verb === 'fx') {
      kind = String(raw[1]);
      target = posEnd >= 3 && raw[2] != null ? String(raw[2]) : (opts.target ? String(opts.target) : '*');
      if (opts.to != null) to = String(opts.to);
    } else if (verb === 'travel') {
      if (posEnd < 3) throw new Error(`Ink.cue[${idx}]: travel requires [from, to, opts?]`);
      to = String(raw[2]);
      // Ban literal numeric carry strings (Opus Task #12 / Sol P2 #6): require { from: '...' }, function, or non-numeric token
      if (opts.carry != null && isNumericLiteralCarry(opts.carry)) {
        throw new Error(`Ink.cue[${idx}]: literal numeric carry ${JSON.stringify(opts.carry)} is banned; bind via { from: '<comp>.readouts.<key>' }`);
      }
    } else if (verb === 'morph') {
      if (posEnd < 3) throw new Error(`Ink.cue[${idx}]: morph requires [a, b, opts?]`);
      to = String(raw[2]);
    } else if (verb === 'scale') {
      if (posEnd >= 3 && typeof raw[2] === 'number') k = raw[2];
      if (k == null || !Number.isFinite(k)) k = 1.2;
      if (k < 0.6 || k > 1.6) {
        throw new Error(`Ink.cue[${idx}]: scale k=${k} outside allowed range [0.6, 1.6]`);
      }
    } else if (verb === 'annotate') {
      if (posEnd >= 3 && raw[2] != null) label = raw[2];
    } else if (verb === 'mark' || verb === 'cross') {
      if (posEnd >= 3 && typeof raw[2] === 'string') kind = raw[2];
    }

    if (verb === 'appear') kind = kind || 'draw';
    if (verb === 'disappear') {
      kind = kind || 'undraw';
      if (opts.isValueChange && kind === 'fade') {
        throw new Error(`Ink.cue[${idx}]: disappear with how:"fade" is banned for changing values`);
      }
    }
    if (verb === 'cross') kind = kind || 'strike';
    if (spec.kinds && kind && !spec.kinds.includes(kind)) {
      throw new Error(`Ink.cue[${idx}]: invalid kind/how "${kind}" for ${verb}`);
    }

    const ease = opts.ease || spec.ease;
    if (!EASINGS[ease]) {
      throw new Error(`Ink.cue[${idx}]: invalid easing "${ease}" (allowed: io, out, smoothstep, back1)`);
    }

    const dur = Math.max(0.01, opts.dur != null ? Number(opts.dur) : spec.dur);
    const push = verb === 'spotlight' ? clamp(opts.push != null ? Number(opts.push) : 1.0, 1.0, 1.3) : 1.0;

    return {
      index: idx,
      verb,
      target,
      to,
      kind,
      label,
      k,
      push,
      ease,
      dur,
      opts,
      spec,
    };
  }

  function intervalsOverlap(a0, a1, b0, b1) {
    return a0 < b1 - 1e-4 && b0 < a1 - 1e-4;
  }

  function shiftCueTo(item, nextStart) {
    const delta = nextStart - item.start;
    if (delta <= 0) return;
    item.start += delta;
    item.endIn += delta;
    if (item.until != null) item.until += delta;
    item.end += delta;
  }

  function compile(cues, compileOpts) {
    const o = compileOpts || {};
    const list = Array.isArray(cues) ? cues : [];
    const knownParts = o.parts ? new Set(Array.isArray(o.parts) ? o.parts : Object.keys(o.parts)) : null;
    const compiled = [];
    let prevStart = 0;
    let prevEnd = 0;
    let maxEnd = 0;

    for (let i = 0; i < list.length; i++) {
      const c = normalizeCue(list[i], i);
      if (knownParts) {
        const allowWild = c.target === '*' || (c.verb === 'camera' && c.target === 'wide');
        if (!allowWild && !knownParts.has(c.target)) {
          throw new Error(`Ink.cue[${i}]: unknown target "${c.target}"`);
        }
        if (c.to && c.to !== '*' && !knownParts.has(c.to)) {
          throw new Error(`Ink.cue[${i}]: unknown target "${c.to}"`);
        }
      }

      const co = c.opts;
      let start;
      if (co.with === 'prev') {
        start = prevStart;
      } else if (co.at != null) {
        start = Math.max(0, parseRelTime(co.at, prevEnd));
      } else {
        const minHold = co.hold ? Math.max(0.8, co.hold === true ? 0.8 : Number(co.hold)) : (o.autoHold ? 0.8 : 0);
        start = compiled.length === 0 ? 0 : prevEnd + minHold;
      }

      const endIn = start + c.dur;
      let until = null;
      let revEnd = endIn;
      let revDur = co.revDur != null ? Math.max(0.05, Number(co.revDur)) : Math.min(c.dur, 0.45);

      if (co.until != null) {
        until = parseRelTime(co.until, endIn);
        if (until < endIn) until = endIn;
        revEnd = until + revDur;
      } else if (c.verb === 'travel' && co.hold !== true) {
        // Sol P1 #6 / Opus Task #12: finite lifetime for travel by default (fades after arrival + 0.3s)
        until = endIn;
        revDur = 0.3;
        revEnd = endIn + 0.3;
      }

      const item = Object.assign({}, c, {
        start,
        endIn,
        until,
        revDur,
        end: revEnd,
      });

      compiled.push(item);
      prevStart = item.start;
      prevEnd = item.endIn;
    }

    // Resolve focus & same-target scale conflicts: fixed first, then finite queued cues before indefinite ones (Sol P1 #1)
    const resolveConflicts = (filterFn, errMsgFn) => {
      const group = compiled.filter(filterFn);
      if (group.length < 2) return;
      const fixed = group
        .filter((c) => !(o.queue || c.opts.queue))
        .sort((a, b) => a.start - b.start || a.index - b.index);
      const queued = group
        .filter((c) => Boolean(o.queue || c.opts.queue))
        .sort((a, b) => {
          const finA = a.until != null ? 0 : 1;
          const finB = b.until != null ? 0 : 1;
          if (finA !== finB) return finA - finB;
          if (a.start !== b.start) return a.start - b.start;
          return a.index - b.index;
        });

      const placed = [];
      for (const cur of fixed) {
        const cEnd = cur.until != null ? cur.end : Infinity;
        for (const prev of placed) {
          const prevEnd = prev.until != null ? prev.end : Infinity;
          if (intervalsOverlap(cur.start, cEnd, prev.start, prevEnd)) {
            throw new Error(errMsgFn(cur, prev, prevEnd));
          }
        }
        placed.push(cur);
      }

      for (const cur of queued) {
        let moved = true;
        let guard = 0;
        while (moved && guard++ < placed.length + 6) {
          moved = false;
          placed.sort((a, b) => a.start - b.start || a.index - b.index);
          const cEnd = cur.until != null ? cur.end : Infinity;
          for (const other of placed) {
            const oEnd = other.until != null ? other.end : Infinity;
            if (intervalsOverlap(cur.start, cEnd, other.start, oEnd)) {
              if (!Number.isFinite(oEnd)) {
                throw new Error(errMsgFn(cur, other, oEnd));
              }
              shiftCueTo(cur, oEnd);
              moved = true;
              break;
            }
          }
        }
        placed.push(cur);
      }
    };

    resolveConflicts(
      (c) => c.spec.focus,
      (cur, prev, prevEndF) => `Ink.cue[${cur.index}]: focus conflict between ${cur.verb}(${cur.target}) at ${cur.start.toFixed(2)}s and ${prev.verb}(${prev.target}) [${prev.start.toFixed(2)}..${Number.isFinite(prevEndF) ? prevEndF.toFixed(2) : 'end'}]`
    );

    // Same-target scale conflict check
    const scaleTargets = [...new Set(compiled.filter((c) => c.verb === 'scale').map((c) => c.target))];
    for (const stTarget of scaleTargets) {
      resolveConflicts(
        (c) => c.verb === 'scale' && c.target === stTarget,
        (cur) => `Ink.cue[${cur.index}]: competing scale cues on "${cur.target}"`
      );
    }

    // Competing camera cues conflict check
    resolveConflicts(
      (c) => c.verb === 'camera',
      (cur, prev) => `Ink.cue[${cur.index}]: camera conflict between camera(${cur.target}) and camera(${prev.target})`
    );

    for (const item of compiled) {
      if (item.end > maxEnd) maxEnd = item.end;
    }

    // Exact half-open [start, end) sweep-line for max-2-moving-cues validation (Sol P1 #3 & P2 #5)
    if (!o.allowManyMoves) {
      const events = [];
      for (const item of compiled) {
        if (!item.spec.moving) continue;
        if (item.endIn > item.start) {
          events.push({ t: item.start, type: 1, item });
          events.push({ t: item.endIn, type: -1, item });
        }
        if (item.until != null && item.end > item.until) {
          events.push({ t: item.until, type: 1, item });
          events.push({ t: item.end, type: -1, item });
        }
      }
      // Exact numeric timestamp comparison; process end (-1) strictly before start (+1) at equal t
      events.sort((a, b) => (a.t !== b.t ? a.t - b.t : a.type - b.type));
      const activeSet = new Set();
      for (let i = 0; i < events.length; ) {
        const curT = events[i].t;
        while (i < events.length && events[i].t === curT) {
          if (events[i].type === -1) activeSet.delete(events[i].item);
          else activeSet.add(events[i].item);
          i++;
        }
        if (activeSet.size > 2) {
          const names = [...activeSet].map((x) => `${x.verb}:${x.target}`).join(', ');
          throw new Error(`Ink.cue: >2 concurrent moving cues at t=${curT.toFixed(6)}s (${names})`);
        }
      }
    }

    const endHold = o.endHold != null ? Number(o.endHold) : 1.5;
    const dur = Math.max(o.dur != null ? Number(o.dur) : 0, maxEnd + endHold);
    const unifiedDim = Boolean(o.unifiedDim || o.v5 || o.mode === 'video' || o.focusDim === 'theme');
    const focusDim = o.focusDim != null && typeof o.focusDim === 'number' && Number.isFinite(o.focusDim)
      ? Number(o.focusDim)
      : null;

    const focusRanks = {};
    let rankCount = 0;
    const sortedFocusCues = compiled
      .filter((c) => c.spec && c.spec.focus && c.target && c.target !== '*')
      .slice()
      .sort((a, b) => (a.start !== b.start ? a.start - b.start : a.index - b.index));
    for (const fc of sortedFocusCues) {
      if (!(fc.target in focusRanks)) {
        focusRanks[fc.target] = rankCount % 4;
        rankCount += 1;
      }
    }

    return Object.freeze({
      cues: compiled.map((c) => Object.freeze(c)),
      dur,
      endHold,
      unifiedDim,
      focusDim,
      focusRanks: Object.freeze(focusRanks),
    });
  }

  function cueStrength(c, t) {
    if (t < c.start) return 0;
    const easeFn = EASINGS[c.ease] || EASINGS.io;
    if (t <= c.endIn) {
      return easeFn((t - c.start) / Math.max(1e-6, c.endIn - c.start));
    }
    if (c.until == null || t <= c.until) return 1;
    if (t < c.end) {
      return 1 - easeFn((t - c.until) / Math.max(1e-6, c.end - c.until));
    }
    return 0;
  }

  // Downward-only match: parent cue lights its children, child cue NEVER lights its parent container.
  function targetMatches(targetId, cueTarget) {
    if (!targetId || !cueTarget) return false;
    return targetId === cueTarget || targetId.startsWith(cueTarget + '.');
  }

  // True when targetId is an ancestor container holding cueTarget (stays un-dimmed with live: 0).
  function isAncestorOf(targetId, cueTarget) {
    if (!targetId || !cueTarget) return false;
    return cueTarget.startsWith(targetId + '.');
  }

  function state(plan, t, targetId, opts) {
    const o = opts || {};
    const dark = Boolean(o.dark);
    const cues = plan && plan.cues ? plan.cues : [];

    let a = 1;
    let k = 1;
    let live = 0;
    let dim = 1;
    let draw = 1;
    let fillA = 1;
    let wipe = 1;
    let visible = true;
    let morph = null;
    let hasLiveChild = false;
    const activeVerbs = [];

    let maxSpot = 0;
    let spotMatched = false;
    let spotAncestor = false;
    let spotPush = 1;
    // V5 (W2-A): one symmetric spotlight dim in rose and night, matching the engine focus default (0.45).
    let spotDimTarget = 0.45;
    for (const c of cues) {
      if (c.verb !== 'spotlight') continue;
      const p = cueStrength(c, t);
      if (p <= 0.002) continue;
      if (p > maxSpot) {
        maxSpot = p;
        if (c.opts.dim != null) spotDimTarget = Number(c.opts.dim);
      }
      if (targetMatches(targetId, c.target)) {
        spotMatched = true;
        spotPush = Math.max(spotPush, mix(1, c.push, p));
      } else if (isAncestorOf(targetId, c.target)) {
        spotAncestor = true;
      }
    }
    if (maxSpot > 0.002) {
      if (spotMatched) {
        live = Math.max(live, maxSpot);
        k *= spotPush;
        activeVerbs.push('spotlight');
      } else if (spotAncestor) {
        hasLiveChild = true;
      } else if (!o.dimExempt) {
        dim = mix(1, spotDimTarget, maxSpot);
        a *= dim;
      }
    }

    const defaultFocusDim = o.dim != null
      ? Number(o.dim)
      : (plan && plan.focusDim != null)
        ? Number(plan.focusDim)
        : focusDimFor(dark);
    let maxFocus = 0;
    let focusMatched = false;
    let focusAncestor = false;
    let focusDimTarget = defaultFocusDim;
    for (const c of cues) {
      if (c.verb !== 'focus') continue;
      const p = cueStrength(c, t);
      if (p <= 0.002) continue;
      if (p > maxFocus) {
        maxFocus = p;
        focusDimTarget = c.opts.dim != null ? Number(c.opts.dim) : defaultFocusDim;
      }
      if (c.target === '*' || targetMatches(targetId, c.target)) {
        focusMatched = true;
      } else if (isAncestorOf(targetId, c.target)) {
        focusAncestor = true;
      }
    }
    if (maxFocus > 0.002) {
      if (focusMatched) {
        activeVerbs.push('focus');
      } else if (focusAncestor) {
        hasLiveChild = true;
      } else if (!o.dimExempt) {
        const fDim = mix(1, focusDimTarget, maxFocus);
        dim = Math.min(dim, fDim);
        a *= fDim;
      }
    }

    for (const c of cues) {
      if (c.target !== targetId) continue;

      if (c.verb === 'appear') {
        activeVerbs.push('appear');
        if (t < c.start) {
          visible = false;
          a = 0;
          draw = 0;
          fillA = 0;
          wipe = 0;
        } else {
          const p = EASINGS[c.ease](clamp((t - c.start) / c.dur, 0, 1));
          if (c.kind === 'draw') {
            draw = p;
            const fillStart = c.start + Math.min(0.15, c.dur * 0.45);
            fillA = clamp((t - fillStart) / Math.max(0.12, c.dur - 0.15), 0, 1);
          } else if (c.kind === 'pop') {
            const pBack = EASINGS.back1(clamp((t - c.start) / c.dur, 0, 1));
            k *= mix(0.85, 1.0, pBack);
            a *= clamp(p * 1.4, 0, 1);
          } else if (c.kind === 'grow') {
            k *= mix(0.05, 1.0, p);
            a *= clamp(p * 1.3, 0, 1);
          } else if (c.kind === 'wipe') {
            wipe = p;
          }
        }
      } else if (c.verb === 'disappear') {
        if (t >= c.start) {
          activeVerbs.push('disappear');
          const p = EASINGS[c.ease](clamp((t - c.start) / c.dur, 0, 1));
          if (p >= 0.998) visible = false;
          if (c.kind === 'undraw') {
            draw = Math.min(draw, 1 - p);
            fillA = Math.min(fillA, 1 - clamp(p * 1.4, 0, 1));
            a *= 1 - clamp((p - 0.7) / 0.3, 0, 1);
          } else if (c.kind === 'shrink') {
            k *= Math.max(0.02, 1 - p);
            a *= 1 - p;
          } else {
            a *= 1 - p;
          }
        }
      } else if (c.verb === 'fade') {
        const p = cueStrength(c, t);
        if (p > 0.002) {
          activeVerbs.push('fade');
          const targetAlpha = c.opts.to != null ? Number(c.opts.to) : (dark ? 0.40 : 0.50);
          a *= mix(1, targetAlpha, p);
        }
      } else if (c.verb === 'scale') {
        const p = cueStrength(c, t);
        if (p > 0.002) {
          activeVerbs.push('scale');
          k *= mix(1, c.k, p);
        }
      } else if (c.verb === 'glow') {
        const p = cueStrength(c, t);
        if (p > 0.002) {
          activeVerbs.push('glow');
          // V5 (W2-A): glow lights the target in BOTH palettes (C1 ladder via S.g({ live }) / plotBox({ live })).
          live = Math.max(live, p);
        }
      } else if (c.verb === 'cross' && c.kind === 'hatch') {
        const p = cueStrength(c, t);
        if (p > 0.002) {
          activeVerbs.push('cross');
          a *= mix(1, 0.50, p);
        }
      } else if (c.verb === 'morph') {
        const p = clamp((t - c.start) / c.dur, 0, 1);
        if (t >= c.start) {
          activeVerbs.push('morph');
          morph = { p: EASINGS[c.ease](p), to: c.to, match: c.opts.match || 'auto' };
        }
      }
    }

    let rank = null;
    if ((live > 0.05 || focusMatched) && plan && plan.focusRanks && targetId) {
      if (Object.prototype.hasOwnProperty.call(plan.focusRanks, targetId)) {
        rank = plan.focusRanks[targetId];
      } else {
        let bestLen = -1;
        for (const [k, rv] of Object.entries(plan.focusRanks)) {
          if (targetMatches(targetId, k) && k.length > bestLen) {
            bestLen = k.length;
            rank = rv;
          }
        }
      }
    }

    return {
      a: clamp(a, 0, 1),
      scale: k,
      k,
      strokeScale: 1 / Math.max(0.1, k),
      live: clamp(live, 0, 1),
      rank,
      _focusRank: rank,
      _focusGroup: targetId || null,
      dim: clamp(dim, 0, 1),
      draw: clamp(draw, 0, 1),
      fillA: clamp(fillA, 0, 1),
      wipe: clamp(wipe, 0, 1),
      visible: visible && a > 0.002,
      hasLiveChild,
      morph,
      activeVerbs,
    };
  }

  // ---------- Camera Helpers (V3 §2.2 + Decision 5A+ Optical-Centered Safe-Clamped) ----------
  const STAGE_W = 1920;
  const STAGE_H = 1080;
  const PLATE = Object.freeze({ x0: 56, y0: 56, x1: 1864, y1: 1024 });
  const SAFE = Object.freeze({ x0: 68, y0: 68, x1: 1852, y1: 1012 });

  const PRESET_MAX_SCALE = Object.freeze({
    push: 1.30,
    close: 1.45,
    detail: 1.65,
    tail: 1.65,
    macro: 2.2,
  });

  function clampCameraCenter(cx, cy, s, box, safeArg) {
    const sc = Math.max(1.0, Number(s) || 1);
    const safe = safeArg || SAFE;
    const plateMinX = (STAGE_W * 0.5) / sc;
    const plateMaxX = STAGE_W - plateMinX;
    const plateMinY = (STAGE_H * 0.5) / sc;
    const plateMaxY = STAGE_H - plateMinY;

    let outCx = clamp(cx, plateMinX, plateMaxX);
    let outCy = clamp(cy, plateMinY, plateMaxY);

    if (box && box.w > 0 && box.h > 0) {
      const boxMinX = (box.x + box.w) - (safe.x1 - STAGE_W * 0.5) / sc;
      const boxMaxX = box.x + (STAGE_W * 0.5 - safe.x0) / sc;
      const boxMinY = (box.y + box.h) - (safe.y1 - STAGE_H * 0.5) / sc;
      const boxMaxY = box.y + (STAGE_H * 0.5 - safe.y0) / sc;
      const loX = Math.max(plateMinX, boxMinX);
      const hiX = Math.min(plateMaxX, boxMaxX);
      const loY = Math.max(plateMinY, boxMinY);
      const hiY = Math.min(plateMaxY, boxMaxY);
      if (loX <= hiX) outCx = clamp(outCx, loX, hiX);
      if (loY <= hiY) outCy = clamp(outCy, loY, hiY);
    }

    return [outCx, outCy];
  }

  function cameraForBox(box, opts) {
    const o = opts || {};
    const tBox = boxOfAnchor(box);
    if (!tBox || !(tBox.w > 0 && tBox.h > 0)) {
      return { x: 0, y: 0, scale: 1, cx: STAGE_W * 0.5, cy: STAGE_H * 0.5, sMaxFit: 1, active: false };
    }

    const safe = o.safe || SAFE;
    const pad = o.pad != null ? Number(o.pad) : 48;
    const doClamp = o.clampToPlate !== false && o.clamp !== false;
    const preset = o.preset ? String(o.preset).toLowerCase() : null;
    const safeW = Math.max(40, safe.x1 - safe.x0);
    const safeH = Math.max(40, safe.y1 - safe.y0);
    const safePad = clamp(pad, 0, Math.min((safeW - 40) * 0.5, (safeH - 40) * 0.5));
    const sMaxFit = Math.min(
      (safeW - 2 * safePad) / Math.max(20, tBox.w),
      (safeH - 2 * safePad) / Math.max(20, tBox.h)
    );

    const presetMax = (preset && PRESET_MAX_SCALE[preset]) || 3.2;
    const reqZoom = o.zoom != null ? Number(o.zoom) : (o.scale != null ? Number(o.scale) : null);
    const maxScale = o.maxScale === 'safe'
      ? Math.max(1.0, sMaxFit)
      : o.maxScale != null
        ? clamp(Number(o.maxScale), 1.0, 5.0)
        : (reqZoom != null ? Math.max(presetMax, clamp(reqZoom, 1.0, 5.0)) : presetMax);

    let wantS;
    if (o.upToSafeFit || o.maxScale === 'safe') {
      wantS = Math.max(1.0, sMaxFit);
    } else if (reqZoom != null && Number.isFinite(reqZoom)) {
      wantS = clamp(reqZoom, 1.0, maxScale);
    } else if (preset === 'detail' || preset === 'tail') {
      const fit = clamp(o.fit != null ? Number(o.fit) : 0.78, 0.15, 0.95);
      wantS = clamp(Math.min((safeW * fit) / Math.max(20, tBox.w), (safeH * fit) / Math.max(20, tBox.h)), 1.0, maxScale);
    } else {
      const fit = clamp(o.fit != null ? Number(o.fit) : 0.62, 0.15, 0.95);
      const effW = Math.max(20, tBox.w + pad * 2);
      const effH = Math.max(20, tBox.h + pad * 2);
      wantS = clamp(Math.min((STAGE_W * fit) / effW, (STAGE_H * fit) / effH), 1.0, maxScale);
    }

    const s = doClamp ? Math.max(1.0, Math.min(wantS, sMaxFit)) : wantS;
    const cx0 = tBox.x + tBox.w * 0.5 + (Number(o.biasX) || 0);
    const cy0 = tBox.y + tBox.h * 0.5 + (Number(o.biasY) || 0);
    const [cx, cy] = doClamp ? clampCameraCenter(cx0, cy0, s, tBox, safe) : [cx0, cy0];

    return {
      x: STAGE_W * 0.5 - cx * s,
      y: STAGE_H * 0.5 - cy * s,
      scale: s,
      cx,
      cy,
      sMaxFit,
      active: s > 1.0001 || Math.abs(cx - STAGE_W * 0.5) > 0.1 || Math.abs(cy - STAGE_H * 0.5) > 0.1,
    };
  }

  function lerpCamera(camA, camB, p, opts) {
    const o = opts || {};
    const u = clamp(Number(p) || 0, 0, 1);
    const a = camA || { cx: STAGE_W * 0.5, cy: STAGE_H * 0.5, scale: 1 };
    const b = camB || { cx: STAGE_W * 0.5, cy: STAGE_H * 0.5, scale: 1 };
    const sA = Number(a.scale) || 1;
    const sB = Number(b.scale) || 1;
    const cxA = a.cx != null ? Number(a.cx) : (STAGE_W * 0.5 - (Number(a.x) || 0)) / sA;
    const cyA = a.cy != null ? Number(a.cy) : (STAGE_H * 0.5 - (Number(a.y) || 0)) / sA;
    const cxB = b.cx != null ? Number(b.cx) : (STAGE_W * 0.5 - (Number(b.x) || 0)) / sB;
    const cyB = b.cy != null ? Number(b.cy) : (STAGE_H * 0.5 - (Number(b.y) || 0)) / sB;

    const sc = mix(sA, sB, u);
    let cx = mix(cxA, cxB, u);
    let cy = mix(cyA, cyB, u);
    const doClamp = o.clampToPlate !== false && o.clamp !== false;
    if (doClamp) {
      [cx, cy] = clampCameraCenter(cx, cy, sc, o.box || null, o.safe || SAFE);
    }

    return {
      x: STAGE_W * 0.5 - cx * sc,
      y: STAGE_H * 0.5 - cy * sc,
      scale: sc,
      cx,
      cy,
      active: sc > 1.0001 || Math.abs(cx - STAGE_W * 0.5) > 0.1 || Math.abs(cy - STAGE_H * 0.5) > 0.1,
    };
  }

  function visibleRect(cam) {
    const c = cam || {};
    const s = Math.max(1e-4, Number(c.scale) || 1);
    const tx = Number(c.x) || 0;
    const ty = Number(c.y) || 0;
    const x0 = (PLATE.x0 - tx) / s;
    const y0 = (PLATE.y0 - ty) / s;
    const x1 = (PLATE.x1 - tx) / s;
    const y1 = (PLATE.y1 - ty) / s;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, x0, y0, x1, y1 };
  }

  function offFrameAlpha(box, cam, p, opts) {
    const o = opts || {};
    if (o.landmark) return 1;
    const b = boxOfAnchor(box);
    if (!b || !(b.w > 0 && b.h > 0)) return 1;
    const vr = visibleRect(cam);
    const ix = Math.max(0, Math.min(b.x + b.w, vr.x1) - Math.max(b.x, vr.x0));
    const iy = Math.max(0, Math.min(b.y + b.h, vr.y1) - Math.max(b.y, vr.y0));
    const insideFrac = (ix * iy) / Math.max(1e-6, b.w * b.h);
    const outsideFrac = 1 - insideFrac;
    const thresh = o.threshold != null ? Number(o.threshold) : 0.20;
    if (outsideFrac <= thresh) return 1;
    if (p == null) return 0;
    const u = clamp((Number(p) - 0.15) / (0.55 - 0.15), 0, 1);
    return 1 - EASINGS.io(u);
  }

  function camera(plan, t, anchors, opts) {
    const o = opts || {};
    const cues = plan && plan.cues ? plan.cues : [];
    const anc = anchors || {};
    let bestCue = null;
    let bestP = 0;
    for (const c of cues) {
      if (c.verb !== 'camera') continue;
      const p = cueStrength(c, t);
      if (p > 0.002 && p >= bestP) {
        bestP = p;
        bestCue = c;
      }
    }
    if (!bestCue || bestCue.target === 'wide' || bestCue.target === '*') {
      return { x: 0, y: 0, scale: 1, active: false, target: null };
    }
    const tBox = boxOfAnchor(anc[bestCue.target]);
    if (!tBox || !(tBox.w > 0 && tBox.h > 0)) {
      return { x: 0, y: 0, scale: 1, active: false, target: bestCue.target };
    }
    const camOpts = Object.assign({}, o, bestCue.opts);
    const targetCam = cameraForBox(tBox, camOpts);
    const doClamp = camOpts.clampToPlate !== false && camOpts.clamp !== false;
    const interp = lerpCamera(
      { cx: STAGE_W * 0.5, cy: STAGE_H * 0.5, scale: 1 },
      targetCam,
      bestP,
      { clampToPlate: doClamp, box: tBox, safe: camOpts.safe }
    );
    return {
      x: interp.x,
      y: interp.y,
      scale: interp.scale,
      active: true,
      target: bestCue.target,
    };
  }

  function drawStrike(S, box, opts) {
    if (!S || !box || !(box.w > 0 && box.h > 0)) return;
    const o = opts || {};
    const cc = o.c || 'c2';
    const w = Math.max(6, Number(o.w != null ? o.w : 6.5));
    const kind = o.kind || 'strike';
    const p = o.p != null ? clamp(Number(o.p), 0, 1) : 1;
    const a = o.a != null ? clamp(Number(o.a), 0, 1) : p;
    if (p <= 0.002 || a <= 0.002) return;
    const overhang = o.overhang != null ? Number(o.overhang) : 8;
    const run = (fn) => (typeof S.g === 'function' ? S.g({ dim: false, reg: true }, fn) : fn());
    const emitLine = (x1, y1, x2, y2, drawP) => {
      const lineOpts = {
        c: cc,
        w,
        strike: true,
        role: 'strike',
        'data-role': 'strike',
        draw: drawP,
        wobble: 0,
        reg: true,
        a,
      };
      if (typeof S.strike === 'function') S.strike(x1, y1, x2, y2, lineOpts);
      else if (typeof S.line === 'function') S.line(x1, y1, x2, y2, lineOpts);
    };

    run(() => {
      if (kind === 'x') {
        const p1 = clamp(p * 2, 0, 1);
        const p2 = clamp((p - 0.35) / 0.65, 0, 1);
        if (p1 > 0.01) emitLine(box.x + 4, box.y + 4, box.x + box.w - 4, box.y + box.h - 4, p1);
        if (p2 > 0.01) emitLine(box.x + box.w - 4, box.y + 4, box.x + 4, box.y + box.h - 4, p2);
      } else {
        emitLine(box.x - overhang, box.y + box.h * 0.78, box.x + box.w + overhang, box.y + box.h * 0.22, p);
      }
    });
  }

  function withCamera(S, cam, drawFn) {
    if (typeof drawFn !== 'function') return;
    const c = cam || { x: 0, y: 0, scale: 1, active: false };
    const sc = Number(c.scale) || 1;
    const prevCamSc = S ? S._cameraScale : undefined;
    if (S) {
      S._cameraScale = sc;
      if (c.active || c.x || c.y || Math.abs(sc - 1) > 1e-4) {
        S._lastCam = { x: Number(c.x) || 0, y: Number(c.y) || 0, scale: sc, active: true };
      } else if (!S._lastCam) {
        S._lastCam = { x: 0, y: 0, scale: 1, active: false };
      }
    }
    try {
      if (S && typeof S.g === 'function' && (c.active || c.x || c.y || Math.abs(sc - 1) > 1e-4)) {
        S.g({ x: c.x || 0, y: c.y || 0, scale: sc }, () => drawFn(S));
      } else {
        drawFn(S);
      }
    } finally {
      if (S) S._cameraScale = prevCamSc;
    }
  }

  // ---------- Morph Helpers ----------
  function resampleClosedPoly(pts, n) {
    if (!Array.isArray(pts) || pts.length < 2) return [];
    const ring = pts.length === 2 ? [pts[0], pts[1], pts[0]] : pts.concat([pts[0]]);
    const cum = [0];
    let total = 0;
    for (let i = 1; i < ring.length; i++) {
      total += Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]);
      cum.push(total);
    }
    if (total < 1e-6) return Array.from({ length: n }, () => pts[0].slice());
    const out = [];
    for (let k = 0; k < n; k++) {
      const target = (total * k) / n;
      let idx = 0;
      while (idx < cum.length - 2 && cum[idx + 1] < target) idx++;
      const segLen = cum[idx + 1] - cum[idx];
      const u = segLen > 1e-6 ? (target - cum[idx]) / segLen : 0;
      out.push([
        mix(ring[idx][0], ring[idx + 1][0], u),
        mix(ring[idx][1], ring[idx + 1][1], u),
      ]);
    }
    return out;
  }

  function polyCenter(pts) {
    let sx = 0, sy = 0;
    for (const [x, y] of pts) { sx += x; sy += y; }
    return pts.length ? [sx / pts.length, sy / pts.length] : [0, 0];
  }

  function morphPoly(ptsA, ptsB, p, nPts) {
    // Guard Sol P2 #8: empty / degenerate polygons
    if (!Array.isArray(ptsA) || !Array.isArray(ptsB) || ptsA.length < 2 || ptsB.length < 2) {
      return [];
    }
    const n = Math.max(4, nPts || 48);
    const rA = resampleClosedPoly(ptsA, n);
    const rB = resampleClosedPoly(ptsB, n);
    if (!rA.length || !rB.length) return [];
    const [cxA, cyA] = polyCenter(rA);
    const [cxB, cyB] = polyCenter(rB);
    const angA = Math.atan2(rA[0][1] - cyA, rA[0][0] - cxA);
    let bestShift = 0, bestDiff = Infinity;
    for (let s = 0; s < n; s++) {
      const angB = Math.atan2(rB[s][1] - cyB, rB[s][0] - cxB);
      let d = Math.abs(angB - angA);
      if (d > Math.PI) d = 2 * Math.PI - d;
      if (d < bestDiff) { bestDiff = d; bestShift = s; }
    }
    const u = clamp(p, 0, 1);
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = rA[i];
      const b = rB[(i + bestShift) % n];
      out.push([mix(a[0], b[0], u), mix(a[1], b[1], u)]);
    }
    return out;
  }

  function morphGrid(gridA, gridB, p) {
    if (!Array.isArray(gridA) || !gridA.length || !Array.isArray(gridB) || !gridB.length) return [];
    const u = clamp(p, 0, 1);
    const rows = Math.max(gridA.length, gridB.length);
    const out = [];
    for (let r = 0; r < rows; r++) {
      const rowA = gridA[Math.min(r, gridA.length - 1)] || [];
      const rowB = gridB[Math.min(r, gridB.length - 1)] || [];
      const cols = Math.max(rowA.length, rowB.length);
      const row = [];
      for (let c = 0; c < cols; c++) {
        const va = rowA[Math.min(c, rowA.length - 1)] || 0;
        const vb = rowB[Math.min(c, rowB.length - 1)] || 0;
        row.push(mix(va, vb, u));
      }
      out.push(row);
    }
    return out;
  }

  // ---------- Occupancy, Readout Carry Binding & Anchor Helpers ----------
  function boxOfAnchor(a) {
    if (!a) return null;
    if (a.box) return a.box;
    if (a.w != null && a.h != null && a.x != null && a.y != null) return { x: a.x, y: a.y, w: a.w, h: a.h };
    if (a.cx != null && a.cy != null) {
      const r = a.r != null ? a.r : 16;
      return { x: a.cx - r, y: a.cy - r, w: r * 2, h: r * 2 };
    }
    return null;
  }

  function boxesHit(a, b, pad) {
    const p = pad || 0;
    return a.x - p < b.x + b.w && a.x + a.w + p > b.x && a.y - p < b.y + b.h && a.y + a.h + p > b.y;
  }

  function estimateLabelDim(str, size, isMath) {
    const s = String(str || '');
    const sz = Math.max(34, Number(size) || 38);
    if (isMath) {
      const clean = s.replace(/\\[a-zA-Z]+/g, 'x').replace(/[{}]/g, '');
      return { w: Math.max(sz * 1.4, clean.length * sz * 0.56), h: sz * 1.15 };
    }
    return { w: Math.max(sz, s.length * sz * 0.62), h: sz * 1.05 };
  }

  function findFreeLabelSpot(targetBox, labelW, labelH, sidePref, occBoxes, within) {
    const cx = targetBox.x + targetBox.w * 0.5;
    const cy = targetBox.y + targetBox.h * 0.5;
    const dirMap = {
      top: [[0, -1], [0.5, -1], [-0.5, -1]],
      bottom: [[0, 1], [0.5, 1], [-0.5, 1]],
      left: [[-1, 0], [-1, -0.5], [-1, 0.5]],
      right: [[1, 0], [1, -0.5], [1, 0.5]],
      auto: [[0, -1], [1, -0.5], [1, 0], [0, 1], [-1, 0], [-1, -0.5], [1, 0.5], [-1, 0.5]],
    };
    const dirs = (dirMap[sidePref] || dirMap.auto).map(([dx, dy]) => {
      const d = Math.hypot(dx, dy) || 1;
      return [dx / d, dy / d];
    });
    const baseDist = Math.max(targetBox.w, targetBox.h) * 0.5 + Math.max(labelW, labelH) * 0.5 + 34;

    if (typeof Ink.spot === 'function') {
      const res = Ink.spot({
        at: [cx, cy],
        w: labelW,
        h: labelH,
        r: baseDist,
        gap: 10,
        dirs,
        boxes: occBoxes,
        within,
      });
      if (res) return res;
    }

    const mults = [1, 1.35, 1.75, 2.2, 2.8];
    for (const m of mults) {
      for (const [ux, uy] of dirs) {
        const px = cx + ux * baseDist * m;
        const py = cy + uy * baseDist * m;
        const cand = { x: px - labelW * 0.5, y: py - labelH * 0.5, w: labelW, h: labelH };
        if (within && (cand.x < within.x || cand.x + cand.w > within.x + within.w || cand.y < within.y || cand.y + cand.h > within.y + within.h)) {
          continue;
        }
        if (occBoxes.some((b) => boxesHit(cand, b, 8))) continue;
        return [px, py];
      }
    }
    return null;
  }

  function resolvePath(root, dotPath) {
    if (!root || !dotPath) return undefined;
    const parts = String(dotPath).split('.');
    let cur = root;
    for (const key of parts) {
      if (cur == null || typeof cur !== 'object') return undefined;
      cur = cur[key];
    }
    return cur;
  }

  function resolveCarryText(carrySpec, readouts) {
    if (carrySpec == null) return null;
    if (typeof carrySpec === 'function') {
      const v = carrySpec(readouts || {});
      return v == null ? null : String(v);
    }
    if (typeof carrySpec === 'object' && carrySpec.from) {
      let val = resolvePath(readouts, carrySpec.from);
      if (val === undefined) return carrySpec.fallback != null ? String(carrySpec.fallback) : null;
      if (typeof val === 'number' && Number.isFinite(val)) {
        const dec = carrySpec.dec != null ? carrySpec.dec : 0;
        const eps = 0.5 * Math.pow(10, -dec);
        const absStr = Math.abs(val) < eps ? (0).toFixed(dec) : Math.abs(val).toFixed(dec);
        const sgn = val <= -eps ? '\u2212' : (carrySpec.sign && val > eps ? '+' : '');
        val = sgn + absStr;
      }
      return (carrySpec.prefix || '') + String(val) + (carrySpec.unit || '') + (carrySpec.suffix || '');
    }
    return String(carrySpec);
  }

  // ---------- Overlay Pass ----------
  function overlay(S, plan, t, anchors, opts) {
    const o = opts || {};
    const cues = plan && plan.cues ? plan.cues : [];
    const dark = Boolean((S && S.pal && S.pal.dark) || o.dark);
    const muted = Boolean(o.mute || (S && S._inkMute) || global.__inkMute);
    const within = o.within || { x: 74, y: 74, w: 1772, h: 932 };
    const anc = anchors || {};
    const readouts = o.readouts || {};

    const occBoxes = [];
    for (const [id, val] of Object.entries(anc)) {
      const b = boxOfAnchor(val);
      if (b) occBoxes.push({ id, box: b });
    }
    const placedBoxes = [];
    const issues = [];
    const active = [];
    if (S && typeof S.focus === 'function' && plan && plan.focusRanks && Object.keys(plan.focusRanks).length) {
      S.focus({ ranks: Object.assign({}, plan.focusRanks), t });
    }
    const rankOf = (tid) => {
      if (!plan || !plan.focusRanks || !tid) return undefined;
      if (Object.prototype.hasOwnProperty.call(plan.focusRanks, tid)) return plan.focusRanks[tid];
      let bestLen = -1;
      let best = undefined;
      for (const [k, rv] of Object.entries(plan.focusRanks)) {
        if (targetMatches(tid, k) && k.length > bestLen) {
          bestLen = k.length;
          best = rv;
        }
      }
      return best;
    };
    // V5 (W2-A): every cue mark is the focus itself, so it never fades with the engine focus dim (0.45).
    const keep = (fn, targetId) => {
      if (!S || typeof S.g !== 'function') return fn();
      const gOpts = { dim: false };
      if (targetId) {
        gOpts._focusGroup = targetId;
        const rk = rankOf(targetId);
        if (rk != null) gOpts._focusRank = rk;
      }
      return S.g(gOpts, fn);
    };
    // Filter-free C1 rim glow around a target box (rose + night). Scenes that already light their own
    // S.plotBox({ live }) can pass { rim: false } on the cue.
    const rimGlow = (b, tok, live) => {
      if (!b || !(live > 0.002) || !S || typeof S.focusGlow !== 'function') return;
      S.focusGlow({ x: b.x, y: b.y, w: b.w, h: b.h, r: 6 }, { tok, live });
    };

    for (const c of cues) {
      if (c.verb !== 'scale') continue;
      const p = cueStrength(c, t);
      if (p <= 0.02) continue;
      const k = mix(1, c.k, p);
      if (k <= 1.01) continue;
      const tb = boxOfAnchor(anc[c.target]);
      if (!tb) continue;
      const grown = {
        x: tb.x - tb.w * (k - 1) * 0.5,
        y: tb.y - tb.h * (k - 1) * 0.5,
        w: tb.w * k,
        h: tb.h * k,
      };
      for (const other of occBoxes) {
        if (other.id === c.target || targetMatches(other.id, c.target)) continue;
        if (boxesHit(grown, other.box, 2) && c.opts.room !== 'fade') {
          const msg = `scale("${c.target}", ${c.k}) collides with "${other.id}"`;
          issues.push(msg);
          if (S && typeof S.issue === 'function') S.issue('scale-collision', msg);
        }
      }
    }

    for (const c of cues) {
      if (!c.spec.overlay) continue;
      const p = cueStrength(c, t);
      if (p <= 0.002) continue;
      active.push({ verb: c.verb, target: c.target, p });

      const tAnchor = anc[c.target];
      const tBox = boxOfAnchor(tAnchor);

      if (c.verb === 'spotlight' || c.verb === 'glow') {
        // V5 (W2-A pick A, "neon only"): the same light in rose and night. The target's own live (state().live)
        // drives the C1 ladder; the overlay adds the filter-free rim glow around the (pushed) box. No rings, no
        // circles, no CSS/SVG filters. An explicit opts.kind adds a W1 micro.marker on top (both palettes).
        if (!tBox) continue;
        const k = c.verb === 'spotlight' ? mix(1, c.push, p) : 1;
        const gb = k === 1 ? tBox : {
          x: tBox.x - tBox.w * (k - 1) * 0.5, y: tBox.y - tBox.h * (k - 1) * 0.5, w: tBox.w * k, h: tBox.h * k,
        };
        const tok = c.opts.c || 'c3';
        keep(() => {
          if (c.opts.rim !== false) rimGlow(gb, tok, p);
          if (c.opts.kind && Ink.micro && typeof Ink.micro.marker === 'function') {
            Ink.micro.marker(S, gb, { kind: c.opts.kind, c: tok, draw: p, a: p, within });
          }
        }, c.target);
      } else if (c.verb === 'mark') {
        if (!tBox) continue;
        if (Ink.micro && typeof Ink.micro.marker === 'function') {
          keep(() => Ink.micro.marker(S, tBox, {
            kind: c.kind || undefined,
            c: c.opts.c || 'c3',
            dir: c.opts.dir,
            draw: p,
            a: p,
            within,
          }), c.target);
        }
      } else if (c.verb === 'fx') {
        if (Ink.fx && typeof Ink.fx.run === 'function') {
          const resolved = {
            anchors: anc,
            readouts,
          };
          if (tAnchor) {
            resolved.target = tAnchor;
            resolved.from = tAnchor;
          }
          if (tBox) resolved.box = tBox;
          if (c.to && anc[c.to]) resolved.to = anc[c.to];
          Ink.fx.run(S, c.kind, resolved, p, Object.assign({}, c.opts, { mute: muted }));
        }
      } else if (c.verb === 'cross') {
        if (!tBox) continue;
        const cc = c.opts.c || (c.kind === 'hatch' ? 'mute' : 'c2');
        if (c.kind === 'hatch') {
          Ink.micro.rectSharp(S, tBox.x, tBox.y, tBox.w, tBox.h, {
            c: cc, fc: cc, fill: 'hatch', w: 0, a: p * 0.9,
          });
        } else {
          drawStrike(S, tBox, { kind: c.kind, c: cc, w: c.opts.w, p, a: p, overhang: c.opts.overhang });
        }
      } else if (c.verb === 'annotate') {
        if (!tBox) continue;
        const lbl = c.label != null ? String(c.label) : '';
        const isMath = Boolean(c.opts.math || lbl.indexOf('\\') !== -1);
        const size = Math.max(34, Number(c.opts.size) || 44);
        // V5 (W2-A pick B): the note is a Soft Pastel S.tag pill, so reserve the pill (padX 24, padY 10), not just glyphs.
        const dim0 = estimateLabelDim(lbl, size, isMath);
        const dim = { w: dim0.w + 48, h: dim0.h + 20 };

        const allOcc = occBoxes.map((x) => x.box).concat(placedBoxes);
        let pos = null;
        if (c.opts.pos) {
          const cand = { x: c.opts.pos[0] - dim.w * 0.5, y: c.opts.pos[1] - dim.h * 0.5, w: dim.w, h: dim.h };
          if (!allOcc.some((b) => boxesHit(cand, b, 6))) pos = c.opts.pos;
        } else {
          pos = findFreeLabelSpot(tBox, dim.w, dim.h, c.opts.side || 'auto', allOcc, within);
        }

        if (!pos) {
          const msg = `annotate("${c.target}", "${lbl}") found no free space`;
          issues.push(msg);
          if (S && typeof S.issue === 'function') S.issue('annotate-collision', msg);
          continue;
        }

        const pillBox = { x: pos[0] - dim.w * 0.5, y: pos[1] - dim.h * 0.5, w: dim.w, h: dim.h };
        placedBoxes.push(pillBox);
        const pLeader = clamp(p / 0.67, 0, 1);
        const pLabel = clamp((p - 0.50) / 0.50, 0, 1);
        const tok = c.opts.c || 'c3';
        keep(() => {
          // Pastel tag note (c3 pill, ink text, KaTeX when the label is LaTeX).
          let pill = pillBox;
          if (!muted && pLabel > 0.02 && typeof S.tag === 'function') {
            const tb = S.tag(pos[0], pos[1], lbl, { c: tok, textC: c.opts.labelC || 'ink', size, math: isMath, preserveCase: true, a: pLabel });
            if (tb && tb.w > 0) pill = tb;
          }
          // 4 px c3 leader from the target edge to the pill's facing side (bounded by within).
          const pcx = pill.x + pill.w * 0.5;
          const pcy = pill.y + pill.h * 0.5;
          const tcx = tBox.x + tBox.w * 0.5;
          const tcy = tBox.y + tBox.h * 0.5;
          const vert = Math.abs(pcy - tcy) - (pill.h + tBox.h) * 0.5 > Math.abs(pcx - tcx) - (pill.w + tBox.w) * 0.5;
          const end = vert
            ? [pcx, pcy < tcy ? pill.y + pill.h + 2 : pill.y - 2]
            : [pcx < tcx ? pill.x + pill.w + 2 : pill.x - 2, pcy];
          Ink.micro.leader(S, tBox, end, { c: tok, label: null, elbow: c.opts.elbow, draw: pLeader, a: p, within, mute: muted });
          // Quiet accent on the target: the W1 wax underline.
          if (c.opts.accent !== false && typeof Ink.micro.marker === 'function') {
            Ink.micro.marker(S, tBox, { kind: 'underline', c: tok, draw: p, a: p, within });
          }
        }, c.target);
      } else if (c.verb === 'travel') {
        // V5 (W2-A pick C + B flag, "lit wire + paper flag"): a 6 px mute wire between the facing box edges; the
        // travelled part turns the cue hue and glows (filter-free C1 ladder); the head is a crayon bead on a paper
        // ring; the carried value rides 88 px above it as a 54 px paper flag pill (c3 rim) on a 4 px ink stem.
        // Arrival (last 14 %): the target rim lights and the value lands under the target as the same flag (60 px).
        const fromBox = boxOfAnchor(anc[c.target]);
        const toBox = boxOfAnchor(anc[c.to]);
        if (!fromBox || !toBox) continue;
        const fc = [fromBox.x + fromBox.w * 0.5, fromBox.y + fromBox.h * 0.5];
        const tcen = [toBox.x + toBox.w * 0.5, toBox.y + toBox.h * 0.5];
        const edgeOf = (b, cx, cy, tx, ty, gap) => {
          const dx = tx - cx;
          const dy = ty - cy;
          const sx = Math.abs(dx) > 1e-6 ? (b.w * 0.5) / Math.abs(dx) : Infinity;
          const sy = Math.abs(dy) > 1e-6 ? (b.h * 0.5) / Math.abs(dy) : Infinity;
          const k = Math.min(sx, sy, 1);
          const d = Math.hypot(dx, dy) || 1;
          return [cx + dx * k + (dx / d) * gap, cy + dy * k + (dy / d) * gap];
        };
        const p0 = edgeOf(fromBox, fc[0], fc[1], tcen[0], tcen[1], 14);
        const p1 = edgeOf(toBox, tcen[0], tcen[1], fc[0], fc[1], 14);
        const dx = p1[0] - p0[0];
        const dy = p1[1] - p0[1];
        const dist = Math.hypot(dx, dy) || 1;
        const arcLift = c.opts.path === 'straight' ? 0 : (c.opts.arc != null ? c.opts.arc : -Math.min(110, dist * 0.24));
        const ctrl = [(p0[0] + p1[0]) * 0.5 - (dy / dist) * arcLift, (p0[1] + p1[1]) * 0.5 + (dx / dist) * arcLift];
        const evalPath = (u) => {
          const tU = clamp(u, 0, 1);
          const omt = 1 - tU;
          return [
            omt * omt * p0[0] + 2 * omt * tU * ctrl[0] + tU * tU * p1[0],
            omt * omt * p0[1] + 2 * omt * tU * ctrl[1] + tU * tU * p1[1],
          ];
        };

        const rawT = clamp((t - c.start) / c.dur, 0, 1);
        const uHead = EASINGS[c.ease](rawT);
        const tc = c.opts.c || 'c3';
        const count = Math.max(1, c.opts.count || 1);
        // V5 (W2-A): full strength while in flight (a 0.12 s fade-in, not the whole move as an alpha ramp, which
        // left the token half-transparent mid-flight); fades over [until, end] -> 0 after arrival + 0.3 s.
        const lifeA = t <= c.endIn ? clamp((t - c.start) / 0.12, 0, 1) : p;
        const arrive = clamp((rawT - 0.86) / 0.14, 0, 1);
        const carryStr = resolveCarryText(c.opts.carry, readouts);
        const hasPip = typeof S.pip === 'function';
        const flagPill = { padX: 18, padY: 8, rimC: tc, rimW: 2.4 };
        const N = 40;

        keep(() => Ink.micro.withReg(S, () => {
          const guide = [];
          for (let i = 0; i <= N; i++) guide.push(evalPath(i / N));
          S.path(guide, { c: 'mute', w: 6, a: 0.55 * lifeA, wobble: 0, off: false, reg: true });
          if (uHead > 0.01) {
            const done = [];
            for (let i = 0; i <= N; i++) done.push(evalPath((uHead * i) / N));
            S.path(done, { c: tc, w: 6, a: lifeA, wobble: 0, off: false, reg: true });
            if (typeof S.focusGlow === 'function') S.focusGlow(done, { tok: tc, live: 0.85 * lifeA });
          }

          if (arrive < 0.6) {
            for (let m = count - 1; m >= 0; m--) {
              const um = count === 1 ? uHead : clamp((uHead - m * 0.16) / (1 - (count - 1) * 0.12), 0, 1);
              if (um <= 0.005) continue;
              const [hx, hy] = evalPath(um);
              if (hasPip) {
                S.pip(hx, hy, 20, { c: 'paper', a: lifeA });
                S.pip(hx, hy, 14, { c: tc, a: lifeA });
              } else {
                S.dot(hx, hy, 14, { c: 'ink', fc: tc, fill: 'solid', w: Ink.micro.w(S, 'fine'), a: lifeA });
              }
              if (m === 0 && carryStr != null && !muted) {
                S.line(hx, hy - 22, hx, hy - 50, { c: 'ink', w: 4, a: lifeA, wobble: 0, off: false, reg: true, noCut: true });
                Ink.micro.label(S, carryStr, [hx, hy - 88], {
                  size: 54, c: 'ink', anchor: 'middle', a: lifeA, fixed: true, allowOverlap: true, knockoutPill: flagPill,
                });
              }
            }
          }

          if (arrive > 0) {
            if (c.opts.rim !== false) rimGlow(toBox, tc, arrive * lifeA);
            if (carryStr != null && !muted && c.opts.land !== false) {
              const below = toBox.y + toBox.h + 70 <= within.y + within.h - 40;
              const ly = below ? toBox.y + toBox.h + 70 : toBox.y - 70;
              Ink.micro.label(S, carryStr, [tcen[0], ly], {
                size: 60, c: 'ink', anchor: 'middle', a: Math.min(1, arrive * 1.4) * lifeA, fixed: true, allowOverlap: true, knockoutPill: flagPill,
              });
            }
          }
        }), c.target);
      }
    }

    return { placedBoxes, issues, active };
  }

  function verbs() {
    return Object.keys(VERB_SPECS).reduce((acc, k) => {
      acc[k] = Object.assign({}, VERB_SPECS[k]);
      return acc;
    }, {});
  }

  function camSignature(cam) {
    if (cam === 'wide') return 'wide';
    if (isPlainObj(cam)) {
      return JSON.stringify({ to: cam.to ?? null, fit: cam.fit ?? null, maxScale: cam.maxScale ?? null });
    }
    return String(cam ?? '');
  }

  // ---------- Story-First Beat Plan Validator (V3 §2.1: Ink.stage.compile) ----------
  function compileBeats(beats, opts) {
    const o = opts || {};
    if (!Array.isArray(beats) || beats.length === 0) {
      throw new Error('Ink.stage.compile: beats must be a non-empty array');
    }
    const seenIds = new Set();
    const compiled = [];
    const byId = {};
    let curT = 0;
    let prevCamSig = 'wide';

    for (let i = 0; i < beats.length; i++) {
      const b = beats[i];
      if (!isPlainObj(b)) throw new Error(`Ink.stage.compile[${i}]: beat must be an object`);
      const id = String(b.id || '').trim();
      if (!id) throw new Error(`Ink.stage.compile[${i}]: beat requires non-empty id`);
      if (seenIds.has(id)) throw new Error(`Ink.stage.compile[${i}]: duplicate beat id "${id}"`);
      seenIds.add(id);

      const q = String(b.q || '').trim();
      if (!q) throw new Error(`Ink.stage.compile[${i}] (${id}): beat requires focal question "q"`);
      const qWords = q.split(/\s+/).filter(Boolean).length;
      if (qWords > 8) {
        throw new Error(`Ink.stage.compile[${i}] (${id}): question q has ${qWords} words (max 8)`);
      }

      const focus = b.focus != null ? String(b.focus).trim() : '';
      if (!focus) throw new Error(`Ink.stage.compile[${i}] (${id}): beat requires focus ("*" or partId)`);

      const show = Array.isArray(b.show) ? b.show.map(String) : [];
      if (focus !== '*' && show.length > 3) {
        throw new Error(`Ink.stage.compile[${i}] (${id}): show has ${show.length} groups with focal target "${focus}" (max 3)`);
      }

      const cam = b.cam == null ? 'wide' : b.cam;
      if (i === 0 && cam !== 'wide' && !o.allowNonWideOpen) {
        throw new Error(`Ink.stage.compile[${i}] (${id}): first beat must use cam: "wide"`);
      }
      if (i === beats.length - 1 && cam !== 'wide' && !o.allowNonWideClose) {
        throw new Error(`Ink.stage.compile[${i}] (${id}): last beat must use cam: "wide" for A->B->A parity`);
      }
      let camMoveDur = 0;
      if (cam !== 'wide') {
        if (!isPlainObj(cam) || !cam.to) {
          throw new Error(`Ink.stage.compile[${i}] (${id}): cam must be "wide" or { to, fit?, maxScale? }`);
        }
        if (cam.maxScale != null && (Number(cam.maxScale) < 1.0 || Number(cam.maxScale) > 3.2)) {
          throw new Error(`Ink.stage.compile[${i}] (${id}): cam.maxScale=${cam.maxScale} outside [1.0, 3.2]`);
        }
        camMoveDur = cam.dur != null ? Number(cam.dur) : 1.3;
      }

      const change = b.change == null ? 'none' : b.change;
      if (Array.isArray(change)) {
        if (change.length > 1) {
          throw new Error(`Ink.stage.compile[${i}] (${id}): at most ONE driver per beat (got ${change.length})`);
        }
      } else if (typeof change !== 'string') {
        throw new Error(`Ink.stage.compile[${i}] (${id}): change must be "none" or a single driver name`);
      }
      const changeName = Array.isArray(change) ? (change[0] || 'none') : change;
      const curCamSig = camSignature(cam);
      const hasCamMove = i === 0 ? (cam !== 'wide') : (curCamSig !== prevCamSig);
      prevCamSig = curCamSig;
      const hasChange = changeName !== 'none' && changeName !== '';
      if (hasCamMove && hasChange) {
        throw new Error(`Ink.stage.compile[${i}] (${id}): cannot combine camera move and driver change "${changeName}" in the same beat`);
      }

      const mark = b.mark == null ? null : b.mark;
      if (mark !== null) {
        const validMark = (Array.isArray(mark) && mark.length >= 1 && typeof mark[0] === 'string')
          || (isPlainObj(mark) && typeof mark.target === 'string');
        if (!validMark) {
          throw new Error(`Ink.stage.compile[${i}] (${id}): mark must be null, [partId, label], or { target, label?, kind? }`);
        }
      }

      const defaultHold = (i === 0 && focus === '*' && cam === 'wide') || i === beats.length - 1 ? 2.0 : 1.5;
      const hold = b.hold != null ? Number(b.hold) : defaultHold;
      if (!Number.isFinite(hold) || hold < 1.2) {
        throw new Error(`Ink.stage.compile[${i}] (${id}): hold=${hold} must be >= 1.2s`);
      }
      if (i === 0 && focus === '*' && cam === 'wide' && hold < 2.0 && !o.allowShortIntroHold) {
        throw new Error(`Ink.stage.compile[${i}] (${id}): opening wide overview hold=${hold}s must be >= 2.0s`);
      }
      if (i === beats.length - 1 && hold < 2.0 && !o.allowShortClosingHold) {
        throw new Error(`Ink.stage.compile[${i}] (${id}): closing hold=${hold}s must be >= 2.0s`);
      }

      const actionDur = hasCamMove ? camMoveDur : (hasChange ? (b.changeDur != null ? Number(b.changeDur) : 1.5) : (mark ? 0.8 : 0.6));
      const minBeatDur = 3.0;
      const dur = b.dur != null ? Number(b.dur) : Math.max(minBeatDur, actionDur + hold);
      if (dur < minBeatDur - 1e-6) {
        throw new Error(`Ink.stage.compile[${i}] (${id}): beat duration ${dur}s must be >= 3.0s`);
      }

      const entry = Object.freeze({
        index: i,
        id,
        q,
        focus,
        show: Object.freeze(show.slice()),
        cam: typeof cam === 'string' ? cam : Object.freeze(Object.assign({}, cam)),
        change: changeName,
        mark,
        hold,
        t0: curT,
        t1: curT + dur,
        dur,
      });
      compiled.push(entry);
      byId[id] = entry;
      curT += dur;
    }

    return Object.freeze({
      beats: Object.freeze(compiled),
      byId: Object.freeze(byId),
      dur: curT,
      at(t) {
        const tt = Math.max(0, Number(t) || 0);
        for (let i = 0; i < compiled.length; i++) {
          if (tt < compiled[i].t1 - 1e-6) return compiled[i];
        }
        return compiled[compiled.length - 1];
      },
    });
  }

  Ink.cue = {
    EASINGS,
    SAFE,
    PLATE,
    FOCUS_DIM,
    focusDimFor,
    compile,
    state,
    overlay,
    camera,
    cameraForBox,
    lerpCamera,
    visibleRect,
    offFrameAlpha,
    withCamera,
    drawStrike,
    targetMatches,
    isAncestorOf,
    verbs,
    morphPoly,
    morphGrid,
    morphNum: mix,
  };

  Ink.stage = {
    compile: compileBeats,
  };
})(typeof window !== 'undefined' ? window : globalThis);
