(function (global) {
  'use strict';
  // Story runtime (spec/contracts.md section 3): registries, the schema validator, the PURE
  // resolver, layout slots, and the browser runtime Ink.story. No DOM access at load time: this
  // file also runs in node's vm with only `Ink` present (plus Ink.tokens for resolve).
  const Ink = (global.Ink = global.Ink || {});
  const FORMS = (Ink._forms = Ink._forms || {});
  const PATTERNS = (Ink._patterns = Ink._patterns || {});
  const SLOTS = (Ink._slotDefs = Ink._slotDefs || {});
  const RECIPES = (Ink._recipes = Ink._recipes || {});

  // ---------- hash01: the same function as engine/ink.js (vm has no ink.js) ----------
  function fmix32(h) {
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    return h >>> 0;
  }
  function hash01Local(key, seed) {
    const s = String(key);
    let h1 = (0xdeadbeef ^ (seed | 0)) >>> 0;
    let h2 = (0x41c6ce57 ^ Math.imul(seed | 0, 0x9e3779b1)) >>> 0;
    for (let i = 0; i < s.length; i++) {
      const ch = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    h1 = fmix32(h1 ^ s.length);
    h2 = fmix32(h2 + h1);
    return ((h2 & 0x1fffff) * 4294967296 + h1) / 9007199254740992;
  }
  if (!Ink.hash01) Ink.hash01 = hash01Local;

  // ---------- registries ----------
  function registry(store, kind) {
    return function (id, def) {
      if (id && typeof id === 'object' && kind === 'recipe') { def = id; id = def.id; }
      if (def === undefined) {
        if (!store[id]) throw new Error(`Unknown ${kind}: ${id}`);
        return store[id];
      }
      if (!id || typeof id !== 'string') throw new Error(`Ink.${kind} needs an id`);
      store[id] = def;
      if (kind !== 'recipe') def.id = id;
      return def;
    };
  }
  Ink.form = registry(FORMS, 'form');
  Ink.pattern = registry(PATTERNS, 'pattern');
  Ink.slot = registry(SLOTS, 'slot');
  Ink.recipe = registry(RECIPES, 'recipe');
  Ink.forms = () => Object.keys(FORMS);
  Ink.patterns = () => Object.keys(PATTERNS);
  Ink.recipes = () => Object.keys(RECIPES);

  // ---------- validate ----------
  function show(v) {
    if (v === null) return 'null';
    if (Array.isArray(v)) return 'an array';
    if (typeof v === 'string') return JSON.stringify(v.length > 24 ? v.slice(0, 24) + '...' : v);
    if (typeof v === 'object') return 'an object';
    return String(v);
  }
  const join = (p, k) => (p ? p + '.' + k : k);
  // A name is words. A measured number in it (signed, decimal, 2+ digits, a percent or degree) bypasses the
  // number check, so it fails here; an index or a formula keeps its digit ("layer 1", "CO2", "G1", "IL-6").
  const IS_NAME = /(^|\.)name$|\.names\[\d+\]$/;
  const MEASURE = /(^|[^A-Za-z0-9.\-])([+\-\u2212\u00b1]\d|\d+[.,]\d|\d{2,}(?![A-Za-z])|\d\s*[%\u00b0])/;
  // Grammar: {type:'object', req, opt}, {type:'array', of, min, max, sameLen}, {type:'number', min,
  // max, int}, {type:'string', max}, {type:'bool'}, {enum:[...]}. A schema with neither type nor
  // enum accepts anything (used inside resolve for keys checked later). An optional key set to
  // null counts as absent. The first error wins; one line.
  function validate(s, v, p, parent) {
    if (p === undefined) p = 'data';
    if (!s) return null;
    if (s.enum) return s.enum.includes(v) ? null : `${p}: expected one of ${s.enum.map((e) => JSON.stringify(e)).join(', ')}, got ${show(v)}`;
    switch (s.type) {
      case 'number':
        if (typeof v !== 'number' || !Number.isFinite(v)) return `${p}: expected a number, got ${show(v)}`;
        if (s.int && !Number.isInteger(v)) return `${p}: expected a whole number, got ${v}`;
        if (s.min != null && v < s.min) return `${p}: expected a number >= ${s.min}, got ${v}`;
        if (s.max != null && v > s.max) return `${p}: expected a number <= ${s.max}, got ${v}`;
        return null;
      case 'string':
        if (typeof v !== 'string') return `${p}: expected a string, got ${show(v)}`;
        if (s.max != null && v.length > s.max) return `${p}: expected at most ${s.max} characters, got ${v.length}`;
        if (IS_NAME.test(p) && MEASURE.test(v)) return `${p}: a name holds words only, got ${show(v)}: put the number in its value field, where the kit prints and checks it`;
        return null;
      case 'bool':
        return typeof v === 'boolean' ? null : `${p}: expected true or false, got ${show(v)}`;
      case 'array': {
        if (!Array.isArray(v)) return `${p}: expected an array, got ${show(v)}`;
        if (s.min != null && v.length < s.min) return `${p}: expected at least ${s.min} items, got ${v.length}`;
        if (s.max != null && v.length > s.max) return `${p}: expected at most ${s.max} items, got ${v.length}`;
        if (s.sameLen && parent && Array.isArray(parent[s.sameLen]) && parent[s.sameLen].length !== v.length) {
          return `${p}: expected ${parent[s.sameLen].length} items (one per ${s.sameLen}), got ${v.length}`;
        }
        for (let i = 0; i < v.length; i++) {
          const e = validate(s.of, v[i], `${p}[${i}]`, v);
          if (e) return e;
        }
        return null;
      }
      case 'object': {
        if (!v || typeof v !== 'object' || Array.isArray(v)) return `${p || 'spec'}: expected an object, got ${show(v)}`;
        const req = s.req || {}, opt = s.opt || {};
        for (const k of Object.keys(v)) {
          if (!(k in req) && !(k in opt)) return `${join(p, k)}: unknown key; allowed: ${[...Object.keys(req), ...Object.keys(opt)].join(', ')}`;
        }
        for (const k of Object.keys(req)) {
          if (v[k] === undefined || v[k] === null) return `${join(p, k)}: required`;
          const e = validate(req[k], v[k], join(p, k), v);
          if (e) return e;
        }
        for (const k of Object.keys(opt)) {
          if (v[k] === undefined || v[k] === null) continue;
          const e = validate(opt[k], v[k], join(p, k), v);
          if (e) return e;
        }
        return null;
      }
      default:
        return null;
    }
  }
  Ink.validate = function (schema, value, path) { return validate(schema, value, path === undefined ? 'data' : path); };

  // ---------- resolve (pure) ----------
  const STR = (max) => ({ type: 'string', max });
  const ANY = {};
  const SPEC = {
    type: 'object', req: { id: STR(64) },
    opt: {
      recipe: STR(64), pattern: STR(64), form: STR(64), variant: STR(32), data: ANY, params: ANY, b: ANY,
      driver: ANY, slot: STR(128), title: STR(40), question: STR(200), answer: STR(600), topic: STR(64),
      tags: { type: 'array', of: STR(32), max: 12 }, look: { enum: ['plate', 'poster'] },
      pal: { enum: ['rose', 'night'] }, seed: { type: 'number', int: true, min: 0 },
      vary: { type: 'number', int: true, min: 0 }, motion: { enum: ['calm', 'step', 'teach'] },
      op: STR(32), in: ANY, use: STR(200), tour: ANY,
      fit: {
        type: 'object',
        opt: {
          aspect: { type: 'number', min: 0.4, max: 3.5 },
          minAspect: { type: 'number', min: 0.4, max: 3.5 },
          maxAspect: { type: 'number', min: 0.4, max: 3.5 },
          scale: { type: 'number', min: 0.5, max: 1.35 },
          pad: { type: 'number', min: 0, max: 140 },
        },
      },
    },
  };
  const TOUR_SPEC = {
    type: 'object',
    req: {
      overview: STR(128),
      stops: {
        type: 'array',
        min: 1,
        max: 4,
        of: { type: 'object', req: { at: ANY, fig: STR(128) } },
      },
    },
    opt: { intro: { enum: ['still', 'build'] } },
  };
  const RECIPE_ONLY = ['op', 'in', 'use', 'recipe'];

  function paramsSchema(defs) {
    const opt = {};
    for (const k of Object.keys(defs || {})) opt[k] = { type: 'number', min: defs[k].min, max: defs[k].max };
    return { type: 'object', opt };
  }
  function fillParams(defs, given) {
    const out = {};
    for (const k of Object.keys(defs || {})) out[k] = given && given[k] != null ? given[k] : defs[k].default;
    return out;
  }
  function checkComputed(c, label) {
    if (!c || typeof c !== 'object' || !c.nums) return `${label}: compute must return {nums, ...}`;
    for (const k of Object.keys(c.nums)) {
      if (!Number.isFinite(Number(c.nums[k].value))) return `${label}.nums.${k}: not a finite number (${c.nums[k].value})`;
    }
    return null;
  }
  const fail = (msg) => ({ ok: false, errors: [msg], fig: null });

  Ink.resolve = function (specIn, opts) {
    const o = opts || {};
    try {
      if (!specIn || typeof specIn !== 'object' || Array.isArray(specIn)) return fail('spec: expected an object');
      let spec = { ...specIn };
      if (spec.recipe != null) {
        const rec = RECIPES[spec.recipe];
        if (!rec) return fail(`recipe: unknown recipe ${show(spec.recipe)}; known: ${Object.keys(RECIPES).join(', ') || 'none loaded'}`);
        const merged = { ...rec, ...spec };
        for (const k of ['params', 'b']) if (rec[k] && spec[k]) merged[k] = { ...rec[k], ...spec[k] };
        if (rec.b && spec.b && rec.b.params && spec.b.params) merged.b.params = { ...rec.b.params, ...spec.b.params };
        spec = merged;
      }
      let e = validate(SPEC, spec, '');
      if (e) return fail(e);
      for (const k of RECIPE_ONLY) delete spec[k];
      if (!/^[a-z0-9-]+$/.test(spec.id)) return fail(`id: expected lowercase letters, digits and dashes, got ${show(spec.id)}`);
      if (spec.title && spec.title.trim().split(/\s+/).length > 4) return fail('title: at most 4 words');
      const T = Ink.tokens;
      if (!T) return fail('tokens: Ink.tokens missing (load engine/tokens.js first)');

      if (spec.tour != null) {
        if ((e = validate(TOUR_SPEC, spec.tour, 'tour'))) return fail(e);
        if (spec.form || spec.pattern || spec.slot) {
          return fail('tour: tour specs cannot also set form, pattern, or slot');
        }
        const target = o.target || 'slide';
        if (!(target in T.targets)) return fail(`target: expected one of ${Object.keys(T.targets).join(', ')}, got ${show(target)}`);
        const comp = o.comp || (['slide', 'still', 'column'].includes(target) ? 'static' : 'timed');
        if (!['static', 'timed'].includes(comp)) return fail(`comp: tour supports static, timed, got ${show(comp)}`);
        const seed = spec.seed != null ? spec.seed : 1;
        const vary = spec.vary || 0;
        const scale = T.targets[target];
        const ctx = {
          comp, target, scale, minFont: Math.max(T.type.floor, Math.ceil(T.type.minRenderedPx / scale)),
          seed, vary, swap: vary % 2 === 1, mirror: (vary >> 1) % 2 === 1,
          motion: spec.motion || 'calm', look: spec.look || 'plate', pal: spec.pal || 'rose',
          bgSeed: vary > 0 ? 1 + Math.floor(Ink.hash01('bg:' + vary, seed) * 9999) : seed,
          pick: vary > 0 ? Ink.hash01('pick:' + vary, seed) : 0,
        };
        const outSpec = {
          ...spec, title: spec.title || null, look: ctx.look, pal: ctx.pal, seed, vary, motion: ctx.motion,
        };
        return {
          ok: true, errors: [],
          fig: {
            id: spec.id, spec: outSpec, isTour: true, tour: spec.tour,
            computed: { nums: {}, items: [], steps: [] }, computedB: null, computedLink: null,
            assertions: [], comp, target, ctx,
          },
        };
      }

      if (!spec.pattern) return fail('pattern: required');
      const P = PATTERNS[spec.pattern];
      if (!P) return fail(`pattern: unknown pattern ${show(spec.pattern)}; known: ${Object.keys(PATTERNS).join(', ')}`);
      let F;
      if (spec.slot) {
        const sid = spec.slot.replace(/(\.slot)?\.js$/, '');
        F = SLOTS[sid];
        if (!F) return fail(`slot: no Ink.slot(${show(sid)}) loaded`);
      } else {
        if (!spec.form) return fail('form: required');
        F = FORMS[spec.form];
        if (!F) return fail(`form: unknown form ${show(spec.form)}; known: ${Object.keys(FORMS).join(', ')}`);
      }
      const vKeys = F.variants ? Object.keys(F.variants) : [];
      const variant = vKeys.length ? (spec.variant || vKeys[0]) : null;
      if (vKeys.length && !vKeys.includes(variant)) return fail(`variant: expected one of ${vKeys.map((k) => JSON.stringify(k)).join(', ')}, got ${show(variant)}`);
      const schema = typeof F.schema === 'function' ? F.schema(variant) : F.schema;
      if (spec.data == null) return fail('data: required');
      if ((e = validate(schema, spec.data, 'data'))) return fail(e);
      if ((e = validate(paramsSchema(F.params), spec.params || {}, 'params'))) return fail(e);
      const data = spec.data, params = fillParams(F.params, spec.params);

      const needs = P.needs || [];
      let b = null, driver = null;
      if (needs.includes('b')) {
        if (!spec.b) return fail(`b: required by pattern ${spec.pattern} (the second state, e.g. {"params": {...}})`);
        if ((e = validate({ type: 'object', opt: { data: ANY, params: ANY } }, spec.b, 'b'))) return fail(e);
        if (spec.b.data != null && (e = validate(schema, spec.b.data, 'b.data'))) return fail(e);
        if ((e = validate(paramsSchema(F.params), spec.b.params || {}, 'b.params'))) return fail(e);
        b = { data: spec.b.data != null ? spec.b.data : data, params: fillParams(F.params, { ...params, ...(spec.b.params || {}) }) };
      } else if (spec.b) return fail(`b: pattern ${spec.pattern} does not use b`);
      if (needs.includes('driver')) {
        if (!spec.driver) return fail(`driver: required by pattern ${spec.pattern}`);
        const pk = Object.keys(F.params || {});
        if ((e = validate({ type: 'object', req: { param: { enum: pk }, from: { type: 'number' }, to: { type: 'number' } } }, spec.driver, 'driver'))) return fail(e);
        const pd = F.params[spec.driver.param];
        for (const k of ['from', 'to']) {
          if ((e = validate({ type: 'number', min: pd.min, max: pd.max }, spec.driver[k], 'driver.' + k))) return fail(e);
        }
        driver = { ...spec.driver };
        params[driver.param] = driver.to;   // the asserted (final) state is the end of the sweep
      } else if (spec.driver) return fail(`driver: pattern ${spec.pattern} does not use a driver`);

      const target = o.target || 'slide';
      if (!(target in T.targets)) return fail(`target: expected one of ${Object.keys(T.targets).join(', ')}, got ${show(target)}`);
      const comp = o.comp || (['slide', 'still', 'column'].includes(target) ? 'static' : 'timed');
      if (!(P.comps || ['timed']).includes(comp)) return fail(`comp: pattern ${spec.pattern} supports ${(P.comps || ['timed']).join(', ')}, got ${show(comp)}`);

      // Non-meaning choices only: vary/seed never touch data, params or numbers.
      const seed = spec.seed != null ? spec.seed : 1;
      const vary = spec.vary || 0;
      const scale = T.targets[target];
      const ctx = {
        comp, target, scale, minFont: Math.max(T.type.floor, Math.ceil(T.type.minRenderedPx / scale)),
        // Visible variety in a fixed cycle, so each next vary differs from the last: 1 swaps the two data
        // accents (c1 and c2), 2 flips left and right, 3 does both; every step also redraws the paper grain.
        seed, vary, swap: vary % 2 === 1, mirror: (vary >> 1) % 2 === 1,
        motion: spec.motion || 'calm', look: spec.look || 'plate', pal: spec.pal || 'rose',
        bgSeed: vary > 0 ? 1 + Math.floor(Ink.hash01('bg:' + vary, seed) * 9999) : seed,
        pick: vary > 0 ? Ink.hash01('pick:' + vary, seed) : 0,
      };
      // V5 W5 proportions: a form may ask for a wider solo hero for one variant (plot/bar: 1400 px). F.soloW is a
      // number or (data, variant) => number | null; Ink.slots('solo', ctx) then centres the hero at that width.
      // Every pattern passes fig.ctx to Ink.slots, so the solo hero, partBoxes and tours all see the same slot.
      const soloW = typeof F.soloW === 'function' ? F.soloW(data, variant) : F.soloW;
      if (Number.isFinite(soloW) && soloW > 0) ctx.soloW = soloW;

      const run = (d, p, label) => {
        try {
          return F.compute(d, p, variant);
        } catch (err) {
          throw new Error(/^(data|b\.data|params)/.test(err.message) ? err.message : `${label}: ${err.message}`);
        }
      };
      const computed = run(data, params, 'compute');
      if ((e = checkComputed(computed, 'computed'))) return fail(e);
      let computedB = null;
      if (b) {
        computedB = { ...run(b.data, b.params, 'compute(b)'), ns: 'b' };
        if ((e = checkComputed(computedB, 'computedB'))) return fail(e);
      }
      if (needs.includes('items') && !(computed.items && computed.items.length)) return fail(`items: pattern ${spec.pattern} needs items; ${F.id} gives none`);
      if (needs.includes('steps') && !(computed.steps && computed.steps.length)) return fail(`steps: pattern ${spec.pattern} needs steps; ${F.id} gives none`);
      let computedLink = null;
      if (typeof P.nums === 'function') {
        computedLink = { nums: P.nums({ computed, computedB, form: F, ctx }) || {}, ns: 'link' };
        if ((e = checkComputed(computedLink, 'computedLink'))) return fail(e);
      }
      const assertions = [];
      for (const c of [computed, computedB, computedLink]) {
        if (!c) continue;
        for (const k of Object.keys(c.nums)) {
          const n = c.nums[k];
          if (n.shown) assertions.push({ id: (c.ns ? c.ns + '.' : '') + k, value: n.value, dec: n.dec != null ? n.dec : 2, unit: n.unit || '' });
        }
      }
      const outSpec = {
        ...spec, form: spec.slot ? null : spec.form, variant, data, params,
        title: spec.title || null, look: ctx.look, pal: ctx.pal, seed, vary, motion: ctx.motion,
      };
      return {
        ok: true, errors: [],
        fig: { id: spec.id, spec: outSpec, form: F, variant, data, params, b, driver, computed, computedB, computedLink, assertions, comp, target, ctx },
      };
    } catch (err) {
      return fail(String((err && err.message) || err));
    }
  };

  // ---------- slots (DESIGN.md section 7) ----------
  // solo: hero x 330-1590, y 130-950, a readout docks top-right; ctx.soloW (set by resolve from form.soloW) widens
  // it, centred and kept inside the margins (plot/bar: 1400 px, x 260-1660). wide: hero x m..W-m, y 130-950.
  // hero+read: hero in the left 62 %, the live readout in the right 38 %. pair (compare-two): A | link | B.
  // split: cause left half, effect right half. ctx.mirror flips left and right (not for pair).
  Ink.slots = function (layout, ctx) {
    const T = Ink.tokens, W = T.stage.w, H = T.stage.h;
    const m = ctx && ctx.look === 'plate' ? T.safe.plate : T.safe.margin;
    const y = 130, h = 820;
    let s;
    if (layout === 'hero+read') {
      const cut = Math.round(W * 0.62);
      s = { hero: { x: m, y, w: cut - m - 20, h }, read: { x: cut, y, w: W - m - cut, h } };
    } else if (layout === 'wide') {
      s = { hero: { x: m, y, w: W - 2 * m, h }, read: { x: W - m - 380, y, w: 380, h: 260 } };
    } else if (layout === 'pair') {
      const link = 420, gap = 20, w = (W - 2 * m - link - 2 * gap) / 2;
      s = { a: { x: m, y, w, h }, link: { x: m + w + gap, y, w: link, h }, b: { x: W - m - w, y, w, h }, hero: { x: m, y, w: W - 2 * m, h } };
    } else if (layout === 'split') {
      const w = (W - 2 * m - 40) / 2;
      s = { a: { x: m, y, w, h }, b: { x: W - m - w, y, w, h }, hero: { x: m, y, w: W - 2 * m, h } };
    } else {
      const sw = ctx && ctx.soloW > 0 ? Math.min(W - 2 * m, Math.round(ctx.soloW)) : 0;
      const hero = sw ? { x: Math.round((W - sw) / 2), y, w: sw, h } : { x: 330, y, w: 1260, h };
      s = { hero, read: { x: W - m - 380, y, w: 380, h: 260 } };
    }
    s.ctrl = { x: m, y: H - m - 280, w: 300, h: 280 };
    if (ctx && ctx.mirror && layout !== 'pair') {
      for (const k of Object.keys(s)) s[k] = { ...s[k], x: W - s[k].x - s[k].w };
    }
    return s;
  };

  // ---------- responsive sizing & layout helpers for smaller windows and multi-figure strips ----------
  Ink.boxScale = function (box, opts) {
    const o = opts || {};
    const refW = o.refW || 960, refH = o.refH || 680;
    const min = o.min != null ? o.min : 0.42, max = o.max != null ? o.max : 1;
    const bw = box && box.w > 0 ? box.w : refW;
    const bh = box && box.h > 0 ? box.h : refH;
    const base = Math.min(1, bw / refW, bh / refH);
    if (o.scale != null) {
      const sc = base * Number(o.scale);
      return Math.max(min, Math.min(o.max != null ? o.max : 1.35, sc));
    }
    return Math.max(min, Math.min(max, base));
  };

  Ink.boxMetrics = function (box, ctx, opts) {
    const o = opts || {};
    const sc = Ink.boxScale(box, o);
    const scC = Math.min(1, sc);
    const mf = (ctx && ctx.minFont) || 34;
    const bw = box && box.w > 0 ? box.w : 960;
    const bh = box && box.h > 0 ? box.h : 680;
    const minSide = Math.min(bw, bh);
    const floorL = scC >= 0.9 ? 44 : 36;
    let L = Math.max(mf, floorL, Math.min(58, Math.round(minSide * 0.066)));
    if (o.scale != null) {
      L = Math.max(mf, Math.round(L * Math.min(1.2, Math.max(0.75, Number(o.scale)))));
    }
    const lerp = (lo, hi) => lo + (hi - lo) * scC;
    const pip = (rFull) => Math.max(4.5, +(rFull * (0.35 + 0.65 * scC)).toFixed(1));
    const pad = (pFull) => Math.round(pFull * (0.42 + 0.58 * scC));
    const w = (kind) => {
      if (scC >= 0.92 && o.scale == null) return kind;
      const f = 0.58 + 0.42 * scC;
      if (kind === 'hero') return +(9 * f).toFixed(1);
      if (kind === 'mark') return +(6 * f).toFixed(1);
      if (kind === 'guide') return +(3 * (0.68 + 0.32 * scC)).toFixed(1);
      const n = Number(kind);
      return Number.isFinite(n) ? +(n * (0.6 + 0.4 * scC)).toFixed(1) : kind;
    };
    return {
      sc,
      mf,
      L,
      lerp,
      pip,
      pad,
      w,
      tagPadX: Math.round(lerp(13, 22)),
      tagPadY: Math.round(lerp(6, 10)),
    };
  };

  Ink.fitBox = function (box, opts) {
    if (!box) return box;
    const o = opts || {};
    const px = o.padX != null ? o.padX : (o.pad != null ? o.pad : 0);
    const py = o.padY != null ? o.padY : (o.pad != null ? o.pad : 0);
    const bx = box.x + px, by = box.y + py;
    const bw = Math.max(40, box.w - 2 * px), bh = Math.max(40, box.h - 2 * py);
    let targetAspect = null;
    if (o.aspect != null) targetAspect = Number(o.aspect);
    else if (o.minAspect != null || o.maxAspect != null) {
      const cur = bw / bh;
      const lo = o.minAspect != null ? Number(o.minAspect) : 0;
      const hi = o.maxAspect != null ? Number(o.maxAspect) : Infinity;
      if (cur < lo) targetAspect = lo;
      else if (cur > hi) targetAspect = hi;
    }
    let fw = bw, fh = bh;
    if (targetAspect && targetAspect > 0) {
      if (bw / bh > targetAspect) fw = bh * targetAspect;
      else fh = bw / targetAspect;
    }
    const ax = o.alignX === 'start' ? 0 : o.alignX === 'end' ? 1 : 0.5;
    const ay = o.alignY === 'start' ? 0 : o.alignY === 'end' ? 1 : 0.5;
    return {
      x: bx + (bw - fw) * ax,
      y: by + (bh - fh) * ay,
      w: fw,
      h: fh,
    };
  };

  Ink.layoutBoxes = function (box, n, opts) {
    if (!box || !(n > 0)) return [];
    const o = opts || {};
    const gapDefault = Math.round(Ink.boxMetrics(box).lerp(18, 36));
    const gapX = o.gapX != null ? o.gapX : (o.gap != null ? o.gap : gapDefault);
    const gapY = o.gapY != null ? o.gapY : (o.gap != null ? o.gap : gapDefault);
    const cols = Math.max(1, Math.min(n, o.cols != null ? o.cols : n));
    const rows = o.rows != null ? Math.max(1, o.rows) : Math.ceil(n / cols);
    const cellH = (box.h - Math.max(0, rows - 1) * gapY) / rows;
    const ratios = Array.isArray(o.ratios) && o.ratios.length === cols ? o.ratios : null;
    const sumR = ratios ? (ratios.reduce((a, b) => a + b, 0) || 1) : cols;
    const colWs = ratios
      ? ratios.map((r) => ((box.w - Math.max(0, cols - 1) * gapX) * r) / sumR)
      : Array.from({ length: cols }, () => (box.w - Math.max(0, cols - 1) * gapX) / cols);
    const hasCellFit = o.aspect != null || o.minAspect != null || o.maxAspect != null || o.pad != null || o.padX != null || o.padY != null;
    const cellFit = hasCellFit ? { aspect: o.aspect, minAspect: o.minAspect, maxAspect: o.maxAspect, pad: o.pad, padX: o.padX, padY: o.padY } : null;
    const out = [];
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / cols), c = i % cols;
      let cx = box.x;
      for (let j = 0; j < c; j++) cx += colWs[j] + gapX;
      const raw = { x: cx, y: box.y + r * (cellH + gapY), w: colWs[c], h: cellH };
      out.push(cellFit ? Ink.fitBox(raw, cellFit) : raw);
    }
    return out;
  };

  // ---------- helpers for forms and patterns ----------
  // Progress 0..1 of item i of n under an overall reveal 0..1 (items draw on in order).
  Ink.itemP = (reveal, i, n) => Math.max(0, Math.min(1, reveal * n - i));

  // The nearest clear place for a w x h label near o.at: off every segment in o.lines ([x0, y0, x1, y1]), off every
  // rectangle in o.boxes ({x, y, w, h}), inside o.within. Tries o.dirs (unit vectors, y down) first, then a ring of
  // 16 directions, at growing distances from o.r. Returns [cx, cy], or null when nothing near is clear.
  // Give it the FINAL geometry (not only what is revealed so far), so a label does not jump during a build-up.
  // A step number on a solid disc: the disc hides whatever line runs under it, so the number never sits on a line.
  Ink.badge = function (S, k, x, y, size) {
    S.circle(x, y, size * 0.72, { c: 'ink', fc: 'c3', fill: 'solid', w: 3 });
    S.label(x, y + 2, String(k), { size, font: 'num', c: 'paper', preserveCase: true });
  };

  // Whether the form's own drawing already shows the order of its parts (arrows, tip-to-tail vectors, drawn path).
  Ink.ordered = function (fig) {
    if (!fig) return false;
    const f = typeof fig.form === 'string' ? FORMS[fig.form] : fig.form;
    if (!f || !f.ordered) return false;
    return typeof f.ordered === 'function' ? Boolean(f.ordered(fig.data, fig.variant, fig)) : Boolean(f.ordered);
  };

  Ink.spot = function (o) {
    const [ax, ay] = o.at, w = o.w, h = o.h, gap = o.gap != null ? o.gap : Math.min(w, h) * 0.3, r0 = o.r != null ? o.r : Math.max(w, h) * 0.75;
    // Candidates in order of cost: the caller's directions first, then a ring of 16; a caller's direction one
    // step farther out still beats any ring direction close in.
    const MS = [1, 1.35, 1.8, 2.4, 3.2], cand = [];
    (o.dirs || []).forEach((d, i) => MS.forEach((m) => cand.push([m + i * 0.01, d, m])));
    for (let k = 0; k < 16; k++) MS.forEach((m) => cand.push([m + 0.6 + k * 0.001, [Math.cos((k * Math.PI) / 8), Math.sin((k * Math.PI) / 8)], m]));
    cand.sort((p, q) => p[0] - q[0]);
    const hits = (x0, y0, x1, y1, r) => {
      let t0 = 0, t1 = 1; const dx = x1 - x0, dy = y1 - y0;
      for (const [pp, qq] of [[-dx, x0 - r.x], [dx, r.x + r.w - x0], [-dy, y0 - r.y], [dy, r.y + r.h - y0]]) {
        if (pp === 0) { if (qq < 0) return false; } else { const t = qq / pp; if (pp < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } }
      }
      return true;
    };
    const W = o.within;
    for (const [, [ux, uy], m] of cand) {
      const cx = ax + ux * r0 * m, cy = ay + uy * r0 * m, r = { x: cx - w / 2 - gap, y: cy - h / 2 - gap, w: w + 2 * gap, h: h + 2 * gap };
      if (W && (cx - w / 2 < W.x || cx + w / 2 > W.x + W.w || cy - h / 2 < W.y || cy + h / 2 > W.y + W.h)) continue;
      if ((o.lines || []).some((q) => hits(q[0], q[1], q[2], q[3], r))) continue;
      if ((o.boxes || []).some((b) => b.x < r.x + r.w && b.x + b.w > r.x && b.y < r.y + r.h && b.y + b.h > r.y)) continue;
      return [cx, cy];
    }
    return null;
  };
  // The pattern's call around a form: hero mark, clip to the slot, the form's numbers.
  Ink.formIn = function (S, fig, box, state) {
    if (S && typeof S._onFormState === 'function') S._onFormState(fig, state);
    const fitCfg = state && state.fit === false
      ? null
      : (state && state.fit ? state.fit : (fig && fig.spec && fig.spec.fit ? fig.spec.fit : (fig && fig.form && fig.form.aspect ? fig.form.aspect : null)));
    const targetBox = fitCfg ? Ink.fitBox(box, typeof fitCfg === 'number' ? { aspect: fitCfg } : fitCfg) : box;
    S.hero(() => S.clip(targetBox, () => S.withNums(state.computed, () => fig.form.draw(S, targetBox, fig, state))));
  };

  // Record where each part (computed.items[i]) is drawn when focused, without editing forms.
  // Returns [{ id, name, box, mark, liveBox }, ...].
  Ink.partBoxes = function (fig, boxIn) {
    if (!fig || !fig.form || !fig.computed) return [];
    const c = fig.computed;
    const items = c.items || [];
    const n = items.length;
    if (!n) return [];
    const layoutName = fig.form.stage === 'wide' && !c.readout ? 'wide' : (c.readout ? 'hero+read' : 'solo');
    let box = boxIn || Ink.slots(layoutName, fig.ctx).hero;
    if (fig.spec && fig.spec.fit) box = Ink.fitBox(box, fig.spec.fit);
    else if (fig.form && fig.form.aspect) box = Ink.fitBox(box, typeof fig.form.aspect === 'number' ? { aspect: fig.form.aspect } : fig.form.aspect);
    const recFig = fig.spec && fig.spec.pattern !== 'follow-one'
      ? { ...fig, spec: { ...fig.spec, pattern: 'follow-one' } }
      : fig;
    const mul = (A, B) => [
      A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1],
      A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3],
      A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5],
    ];
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      let M = [1, 0, 0, 1, 0, 0], live = 0, dimOff = 0, nums = c, bLive = null, bAll = null, mark = null, nameBox = null;
      const blk = c.geom && Array.isArray(c.geom.blocks) ? c.geom.blocks[i] : null;
      const stp = fig.data && Array.isArray(fig.data.steps) ? fig.data.steps[i] : null;
      const vec = fig.data && Array.isArray(fig.data.vectors) ? fig.data.vectors[i] : null;
      const nm = (blk && (blk.name || blk.text)) || (stp && stp.name) || (vec && vec.name) || items[i];
      const expand = (b, X, Y) => (b
        ? { x0: Math.min(b.x0, X), y0: Math.min(b.y0, Y), x1: Math.max(b.x1, X), y1: Math.max(b.y1, Y) }
        : { x0: X, y0: Y, x1: X, y1: Y });
      const isVis = (st) => !(st && typeof st === 'object' && !Array.isArray(st) && ((st.a != null && st.a <= 0.002) || (st.draw != null && st.draw <= 0.002)));
      const add = (x, y, st) => {
        if (!Number.isFinite(x) || !Number.isFinite(y) || !isVis(st)) return;
        const itemLive = Boolean(st && typeof st === 'object' && st.live);
        const onLive = Boolean(live || itemLive);
        const onAll = Boolean(onLive || dimOff);
        if (!onLive && !onAll) return;
        const X = M[0] * x + M[2] * y + M[4], Y = M[1] * x + M[3] * y + M[5];
        if (onLive) bLive = expand(bLive, X, Y);
        if (onAll) bAll = expand(bAll, X, Y);
      };
      const text = (x, y, str, o, isLbl, px, py) => {
        const sz = (o && o.size) || 44, pX = px || 0, pY = py || 0;
        const w = 0.68 * sz * String(str).length + 2 * pX, h = sz + 2 * pY, an = (o && o.anchor) || 'middle';
        const x0 = an === 'start' ? x - pX : an === 'end' ? x - w + pX : x - w / 2;
        add(x0, y - h / 2, o); add(x0 + w, y + h / 2, o);
        if (isLbl && isVis(o) && (!o || !o._kind)) {
          const itemLive = Boolean(o && typeof o === 'object' && o.live);
          if ((live || itemLive || dimOff) && String(str).trim().toLowerCase() === String(nm).trim().toLowerCase()) {
            const sc = Math.hypot(M[0], M[1]) || 1;
            const X0 = M[0] * x0 + M[2] * (y - h / 2) + M[4];
            const Y0 = M[1] * x0 + M[3] * (y - h / 2) + M[5];
            nameBox = { x: X0, y: Y0, w: w * sc, h: h * sc, size: sz * sc };
          }
        }
        return { x: x0, y: y - h / 2, w, h };
      };
      const disc = (x, y, r, st) => { add(x - r, y - r, st); add(x + r, y + r, st); };
      const palObj = (Ink.tokens && Ink.tokens.palettes && Ink.tokens.palettes[fig.ctx.pal]) || { dark: false };
      const lookObj = { id: fig.ctx.look || 'plate', fonts: { label: 'sans-serif', num: 'sans-serif', display: 'sans-serif', hand: 'sans-serif' } };
      const S = {
        look: lookObj,
        pal: palObj,
        g(o, fn) {
          if (typeof o === 'function') { fn = o; o = {}; }
          const pM = M, pL = live;
          let L = [1, 0, 0, 1, (o && o.x) || 0, (o && o.y) || 0];
          if (o && o.rot) { const a = (o.rot * Math.PI) / 180; L = mul(L, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]); }
          if (o && o.scale != null) L = mul(L, [o.scale, 0, 0, o.scale, 0, 0]);
          M = mul(M, L);
          if (o && o.live !== undefined && o.live) live = 1;
          try { fn(); } finally { M = pM; live = pL; }
        },
        dim(flag, fn) {
          if (typeof fn !== 'function') { dimOff = flag === false ? 1 : 0; return; }
          const pD = dimOff;
          dimOff = flag === false ? 1 : 0;
          try { fn(); } finally { dimOff = pD; }
        },
        hero: (fn) => fn(), clip: (bx, fn) => fn(),
        withNums(cc, fn) { const p = nums; nums = cc; try { fn(); } finally { nums = p; } },
        issue: () => {},
        line: (x1, y1, x2, y2, st) => { add(x1, y1, st); add(x2, y2, st); },
        arrow: (x1, y1, x2, y2, st) => { add(x1, y1, st); add(x2, y2, st); },
        rect: (x, y, w, h, st) => { add(x, y, st); add(x + w, y + h, st); },
        circle: disc, dot: disc, ring: disc, wedge: disc, arc: disc,
        wave: (x1, y1, x2, y2, st) => { add(x1, y1, st); add(x2, y2, st); },
        brace: (x1, x2, y, st) => { add(x1, y, st); add(x2, y, st); return [(x1 + x2) / 2, y]; },
        bar: (x, y, w, h, f, st) => { add(x, y, st); add(x + w, y + h, st); },
        path: (p, st) => { if (Array.isArray(p)) p.forEach((q) => add(q[0], q[1], st)); },
        poly: (p, st) => { if (Array.isArray(p)) p.forEach((q) => add(q[0], q[1], st)); },
        part: (nm, x, y, sz, p) => disc(x, y, (sz || 200) / 2, p && p.live ? { live: p.live } : p),
        sticker: (nm, x, y, sz, st) => disc(x, y, (sz || 200) / 2, st),
        label: (x, y, s, o) => text(x, y, s, o, true),
        tag: (x, y, s, o) => text(x, y, s, o, false, o && o.padX != null ? o.padX : 24, o && o.padY != null ? o.padY : 10),
        note: (x, y, s, o) => text(x, y, s, o, false),
        math: (x, y, s, o) => text(x, y, String(s).replace(/\\[a-z]+|[{}^_]/g, ''), o),
        num: (x, y, v, o) => text(x, y, String(v), o),
        val(id, x, y, o) { const v = nums && nums.nums[id]; return text(x, y, v ? Number(v.value).toFixed(v.dec != null ? v.dec : 2) : id, o); },
        axes: (cfg) => ({ px: (v) => cfg.x + cfg.w * v, py: (v) => cfg.y + cfg.h * (1 - v), curve() {}, area() {}, dot() {} }),
        table: () => {},
        tw: (t, a, b) => Math.max(0, Math.min(1, (t - a) / ((b - a) || 1e-9))),
        mix: (a, b, p) => a + (b - a) * p,
        clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
        enter: () => 1, pulse: () => 0, key: (t, k) => (k && k.length ? k[k.length - 1][1] : 0),
        rnd: (k) => Ink.hash01(k, fig.ctx.seed), data: (h) => 'data:' + h,
      };
      const state = {
        data: fig.data, params: fig.params, variant: fig.variant, computed: c,
        reveal: 1, focus: i, liveP: 1, t: 0, live: true, role: null,
        mark: (j, x, y) => { if (j === i) mark = { x, y }; },
      };
      try { fig.form.draw(S, box, recFig, state); } catch {}
      const toBox = (r) => (r ? { x: r.x0, y: r.y0, w: r.x1 - r.x0, h: r.y1 - r.y0 } : null);
      const bFinal = bAll || bLive;
      out[i] = {
        id: String(items[i]),
        name: String(nm),
        box: toBox(bFinal),
        liveBox: toBox(bLive),
        mark,
        nameBox,
      };
    }
    return out;
  };

  // ---------- browser runtime ----------
  Ink._meta = Ink._meta || {};
  Ink.story = function (spec, opts) {
    const o = { ...(opts || {}) };
    const page = Ink.pageOpts || {};
    for (const k of ['comp', 'target']) if (page[k]) o[k] = page[k];
    const r = Ink.resolve(spec, o);
    if (!r.ok) throw new Error(`Ink.story(${spec && spec.id}): ${r.errors[0]}`);
    const fig = r.fig;
    if (fig.isTour) {
      throw new Error(`Ink.story(${fig.id}): "${fig.id}" is a tour spec; resolve it with resolveTour() and play it with Ink.tour()`);
    }
    const built = PATTERNS[fig.spec.pattern].build(fig);
    Ink._meta[fig.id] = {
      id: fig.id, comp: fig.comp, target: fig.target, pattern: fig.spec.pattern,
      form: fig.spec.form || fig.spec.slot, variant: fig.variant, assertions: fig.assertions,
      motion: fig.ctx.motion,
      ...(Array.isArray(built.holds) && built.holds.length ? { holds: built.holds } : {}),
    };
    Ink._figs = Ink._figs || {};
    Ink._figs[fig.id] = fig;
    Ink.scene({
      id: fig.id, dur: fig.comp === 'static' ? 1 : built.dur, seed: fig.ctx.bgSeed, layout: built.layout,
      title: built.title || null, heroT: built.heroT != null ? built.heroT : null, static: fig.comp === 'static',
      swap: Boolean(fig.ctx.swap), draw: built.draw,
    });
    return fig.id;
  };

})(typeof window !== 'undefined' ? window : globalThis);
