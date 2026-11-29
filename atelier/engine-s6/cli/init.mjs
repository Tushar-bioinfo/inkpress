import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  ROOT,
  deriveIdFromPath,
  getLibraryDir,
  loadExampleSpec,
  loadKit,
  loadPairs,
  loadProfile,
  pickNextVary,
  suggestFix,
} from './kit.mjs';
import { resolveTour } from './tour.mjs';

export function buildSlotScaffold({ id, pattern = 'one-driver', specId = id } = {}) {
  const needsDriver = ['one-driver', 'break-it'].includes(pattern);
  const baseJson = {
    id: specId,
    pattern,
    slot: `${id}.slot.js`,
    data: { values: [0.3, 0.7, 0.5] },
    ...(needsDriver ? { driver: { param: 'k', from: 0, to: 1 } } : {}),
    ...(pattern === 'compare-two' ? { b: { params: { k: 0.85 } } } : {}),
    question: `How does ${id} change?`,
  };

  const slotJs = `// Scaffolded by ink init --slot (${pattern})
Ink.slot('${id}', {
  params: { k: { min: 0, max: 1, default: 0.4, dec: 2, unit: '' } },
  schema: { type: 'object', req: { values: { type: 'array', min: 2, max: 6, of: { type: 'number' } } } },
  compute(data, params) {
    const out = data.values.reduce((s, v) => s + v, 0) * params.k;
    return {
      nums: { out: { value: out, dec: 2, unit: '', shown: true } },
      readout: 'out',
      readoutLabel: 'y',
      steps: data.values.map((_, i) => ({ focus: i, num: 'out' })),
      broken: params.k >= 0.75,
      items: data.values.map((_, i) => \`part-\${i + 1}\`),
    };
  },
  draw(S, box, fig, state) {
    const labelSize = Math.max((fig.ctx && fig.ctx.minFont) || 34, 36);
    const vals = state.data.values;
    const k = state.params.k;
    const reveal = state.reveal != null ? state.reveal : 1;
    const padX = box.w * 0.12;
    const barW = (box.w - 2 * padX) / vals.length;
    const maxH = box.h * 0.54;
    const baseY = box.y + box.h * 0.76;
    const fc = state.role === 'b' ? 'c2' : 'c1';
    S.g({ reg: true }, () => {
      S.line(box.x + padX, baseY, box.x + box.w - padX, baseY, { c: 'ink', w: 'guide', wobble: 0.25 });
    });
    vals.forEach((v, i) => {
      const partReveal = Math.max(0, Math.min(1, reveal * vals.length - i));
      if (partReveal <= 0.01) return;
      const jitter = (S.rnd('slot-' + i) - 0.5) * 2;
      const h = Math.max(14, maxH * Math.min(1, Math.abs(v * (0.25 + 0.75 * k))) * partReveal);
      const bx = box.x + padX + i * barW + 8;
      S.g({ a: partReveal }, () => {
        S.rect(bx, baseY - h, barW - 16, h, {
          c: 'ink', fc: i === 0 ? fc : 'c4', fill: 'shade', w: 'mark', r: 6,
        });
        if (state.focus === i) {
          S.dot(bx + (barW - 16) * 0.5, baseY - h - 14 + jitter, 7, { c: 'c3' });
        }
      });
    });
    S.val('out', box.x + box.w * 0.5, box.y + box.h * 0.14, { size: labelSize, c: state.computed.broken ? 'c2' : 'c3' });
    S.label(box.x + box.w * 0.5, baseY + labelSize + 10, fig.spec.id, { size: labelSize, c: 'ink' });
  },
});
`;
  return { baseJson, slotJs };
}

function roundToDec(val, dec) {
  const d = dec != null ? Number(dec) : 2;
  const f = Math.pow(10, d);
  return Math.round(val * f) / f;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function pickFirstDrivableParam(form, baseSpec) {
  const formParams = form.params || {};
  const formKeys = Object.keys(formParams);
  if (formKeys.length === 0) return null;
  if (baseSpec && baseSpec.params && typeof baseSpec.params === 'object') {
    for (const k of Object.keys(baseSpec.params)) {
      if (k in formParams) return k;
    }
  }
  return formKeys[0];
}

function buildDriver(pk, pd) {
  // A form may give a param a sensible demo sweep (`try: [from, to]`) when its legal range is far wider.
  if (Array.isArray(pd.try) && pd.try.length === 2) return { param: pk, from: pd.try[0], to: pd.try[1] };
  const dec = pd.dec != null ? pd.dec : 2;
  const lo = pd.min != null ? pd.min : 0;
  const hi = pd.max != null ? pd.max : 1;
  const span = hi - lo;
  let from = clamp(roundToDec(lo + 0.1 * span, dec), lo, hi);
  let to = clamp(roundToDec(hi - 0.1 * span, dec), lo, hi);
  if (from === to) {
    from = lo;
    to = hi;
  }
  return { param: pk, from, to };
}

function pickDistinctParamVal(pd, current) {
  if (Array.isArray(pd.try) && pd.try.length === 2) return pd.try[1] !== current ? pd.try[1] : pd.try[0];
  const dec = pd.dec != null ? pd.dec : 2;
  const min = pd.min != null ? pd.min : current - 10;
  const max = pd.max != null ? pd.max : current + 10;
  const span = max - min;
  const neg = roundToDec(-current, dec);
  if (neg >= min && neg <= max && Math.abs(neg - current) >= 0.15 * span && neg !== current) {
    return neg;
  }
  const cLo = clamp(roundToDec(min + 0.2 * span, dec), min, max);
  const cHi = clamp(roundToDec(max - 0.2 * span, dec), min, max);
  const cands = [cLo, cHi, min, max].filter((v) => v !== current);
  if (cands.length === 0) return current;
  cands.sort((a, b) => Math.abs(b - current) - Math.abs(a - current));
  return cands[0];
}

function pickDefaultPattern(formId, variant, Ink) {
  const installed = Ink.patterns();
  const pairs = loadPairs(ROOT);
  const exact = pairs.find((e) => e.form === formId && (e.variant === variant || e.variant === '*'));
  if (exact) {
    const match = exact.patterns.find((p) => installed.includes(p));
    if (match) return match;
  }
  return installed[0];
}

// --out must name a new .json file: a folder gets a hint, an existing file is kept unless --force.
function checkOutArg(outArg, force) {
  if (!outArg) return 'out: required (--out figs/<name>.json)';
  const abs = path.resolve(outArg);
  const isDir = outArg.endsWith('/') || outArg.endsWith(path.sep) || (fs.existsSync(abs) && fs.statSync(abs).isDirectory());
  if (isDir || !/\.json$/i.test(outArg)) return 'out: give a file name like figs/<id>.json';
  if (fs.existsSync(abs) && !force) return `out: ${outArg} exists | fix: pick another name or pass --force`;
  return null;
}

export function runInit(flags) {
  const formId = flags.form;
  const outArg = flags.out;

  const profile = loadProfile();
  const libraryDir = getLibraryDir(profile);
  const kit = loadKit({ libraryDir });
  const Ink = kit.Ink;

  // --tour --overview <spec|recipe> --stops <part>=<spec|recipe>,... [--intro still|build]
  if (flags.tour) {
    if (!flags.overview || typeof flags.overview !== 'string') {
      console.log('overview: required (--overview <spec|recipe>)');
      return 1;
    }
    if (!flags.stops || typeof flags.stops !== 'string') {
      console.log('stops: required (--stops <part>=<spec|recipe>,...)');
      return 1;
    }
    if (flags.intro != null && !['still', 'build'].includes(flags.intro)) {
      console.log(`intro: expected "still" or "build", got ${JSON.stringify(flags.intro)}`);
      return 1;
    }
    const stops = [];
    for (const part of flags.stops.split(',')) {
      const s = part.trim();
      if (!s) continue;
      const eq = s.indexOf('=');
      if (eq <= 0 || eq === s.length - 1) {
        console.log(`stops: expected <part>=<spec|recipe>, got ${JSON.stringify(s)}`);
        return 1;
      }
      const atRaw = s.slice(0, eq).trim();
      const figRef = s.slice(eq + 1).trim();
      const at = /^\d+$/.test(atRaw) ? Number(atRaw) : atRaw;
      stops.push({ at, fig: figRef });
    }
    if (!stops.length) {
      console.log('stops: at least 1 stop required');
      return 1;
    }
    const outErr = checkOutArg(outArg, flags.force);
    if (outErr) { console.log(outErr); return 1; }

    const absOut = path.resolve(outArg);
    const id = deriveIdFromPath(outArg);
    const spec = {
      id,
      tour: {
        overview: flags.overview,
        ...(flags.intro ? { intro: flags.intro } : {}),
        stops,
      },
    };
    const tr = resolveTour(
      { kind: 'tour', id, spec, specDir: path.dirname(absOut) },
      { flags, profile, kit, mode: profile.mode || 'standard', format: 'video', checkDuration: true },
    );
    if (!tr.ok) {
      console.log(tr.rawFailLine || `FAIL ${id} | ${tr.msg} | fix: ${tr.fix}`);
      return 1;
    }
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    fs.writeFileSync(absOut, JSON.stringify(spec, null, 2) + '\n', 'utf8');
    console.log(outArg);
    return 0;
  }

  // --slot --name <id> [--pattern one-driver|...] --out <figs/id.json>
  if (flags.slot) {
    const outErr = checkOutArg(outArg, flags.force);
    if (outErr) { console.log(outErr); return 1; }
    const absOut = path.resolve(outArg);
    const specId = deriveIdFromPath(outArg);
    const slotId = flags.name ? String(flags.name).trim() : specId;
    if (!/^[a-z0-9][a-z0-9-]*$/.test(slotId)) {
      console.log(`name: expected lowercase slug [a-z0-9-]+, got ${JSON.stringify(slotId)}`);
      return 1;
    }
    const patternIds = Ink.patterns();
    const patternId = flags.pattern || 'one-driver';
    if (!patternIds.includes(patternId)) {
      console.log(`pattern: unknown pattern ${JSON.stringify(patternId)}; available: ${patternIds.join(', ')}`);
      return 1;
    }
    const slotPath = path.join(path.dirname(absOut), `${slotId}.slot.js`);
    if (fs.existsSync(slotPath) && !flags.force) {
      console.log(`out: ${slotPath} exists | fix: pick another name or pass --force`);
      return 1;
    }
    const { baseJson, slotJs } = buildSlotScaffold({ id: slotId, pattern: patternId, specId });
    vm.runInContext(slotJs, kit.vmCtx, { filename: slotPath });
    const pat = Ink.pattern(patternId);
    const comps = Array.isArray(pat.comps) && pat.comps.length ? pat.comps : ['timed'];
    const comp = comps.includes('static') ? 'static' : comps[0];
    const r = Ink.resolve(baseJson, { comp, target: comp === 'static' ? 'slide' : 'html' });
    if (!r.ok) {
      const err = r.errors[0];
      console.log(`FAIL ${specId} | ${err} | fix: ${suggestFix(err)}`);
      return 1;
    }
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    fs.writeFileSync(absOut, JSON.stringify(baseJson, null, 2) + '\n', 'utf8');
    fs.writeFileSync(slotPath, slotJs, 'utf8');
    const relSlot = path.relative(process.cwd(), slotPath);
    if (flags.compact || flags.json) {
      const payload = { ok: true, id: specId, slotId, pattern: patternId, files: [outArg, relSlot && !relSlot.startsWith('..') ? relSlot : slotPath] };
      console.log(flags.compact ? JSON.stringify(payload) : JSON.stringify(payload, null, 2));
    } else {
      console.log(outArg);
      console.log(relSlot && !relSlot.startsWith('..') ? relSlot : slotPath);
    }
    return 0;
  }

  // --recipe <id>: start from a ready recipe (shipped or kept) and change its data.
  if (flags.recipe) {
    const rec = (kit.recipesMeta || []).find((r) => r.id === flags.recipe);
    if (!rec) { console.log(`recipe: unknown recipe ${JSON.stringify(flags.recipe)}; find one with ink pick --q "<words>"`); return 1; }
    const outErr = checkOutArg(outArg, flags.force);
    if (outErr) { console.log(outErr); return 1; }
    if (flags.vary !== undefined && !/^\d+$/.test(String(flags.vary))) {
      console.log(`vary: expected a non-negative integer, got ${JSON.stringify(flags.vary)}`);
      return 1;
    }
    const spec = structuredClone(rec);
    for (const k of ['op', 'in', 'use', 'recipe', 'kept', 'source', 'file']) delete spec[k];
    spec.id = deriveIdFromPath(outArg);
    const absOut = path.resolve(outArg);
    if (flags.vary !== undefined) spec.vary = Number(flags.vary);
    else {   // next arrangement not used yet by the recipe itself, this folder or the library
      const used = new Set([rec.vary || 0, ...pickNextVary({ recipe: rec.id, form: rec.form, variant: rec.variant || null, topic: rec.topic || null, outDir: path.dirname(absOut), libraryDir, excludePath: absOut }).used]);
      let v = 0; while (used.has(v)) v += 1;
      spec.vary = v;
    }
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    fs.writeFileSync(absOut, JSON.stringify(spec, null, 2) + '\n', 'utf8');
    console.log(outArg);
    return 0;
  }
  if (!formId) {
    console.log(`form: required; available: ${Ink.forms().join(', ')}`);
    return 1;
  }
  const outErr = checkOutArg(outArg, flags.force);
  if (outErr) {
    console.log(outErr);
    return 1;
  }

  let form;
  try {
    form = Ink.form(formId);
  } catch {
    console.log(`form: unknown form ${JSON.stringify(formId)}; available: ${Ink.forms().join(', ')}`);
    return 1;
  }

  const variantKeys = form.variants ? Object.keys(form.variants) : [];
  let variant = flags.variant || null;
  if (variantKeys.length) {
    if (!variant) {
      variant = (form.example && form.example.variant && variantKeys.includes(form.example.variant))
        ? form.example.variant
        : variantKeys[0];
    } else if (!variantKeys.includes(variant)) {
      console.log(`variant: expected one of ${variantKeys.join(', ')}, got ${JSON.stringify(variant)}`);
      return 1;
    }
  } else if (variant) {
    console.log(`variant: form ${formId} has no variants`);
    return 1;
  }

  const exSpec = loadExampleSpec(formId, variant, ROOT);
  let baseSpec = null;
  if (exSpec) {
    baseSpec = exSpec;
  } else if (form.example && (!variant || !form.variants || form.example.variant === variant)) {
    baseSpec = {
      form: formId,
      ...(variant ? { variant } : {}),
      data: structuredClone(form.example.data),
      params: structuredClone(form.example.params || {}),
    };
  } else {
    console.log(`no example for ${formId}/${variant || '*'}`);
    return 1;
  }

  const patternIds = Ink.patterns();
  let patternId = flags.pattern || null;
  if (patternId) {
    if (!patternIds.includes(patternId)) {
      console.log(`pattern: unknown pattern ${JSON.stringify(patternId)}; available: ${patternIds.join(', ')}`);
      return 1;
    }
  } else {
    patternId = pickDefaultPattern(formId, variant, Ink)
      || (baseSpec.pattern && patternIds.includes(baseSpec.pattern) ? baseSpec.pattern : patternIds[0]);
  }
  const pattern = Ink.pattern(patternId);

  const absOut = path.resolve(outArg);
  const outDir = path.dirname(absOut);
  const topic = flags.topic != null ? String(flags.topic) : (baseSpec.topic || null);

  let vary;
  let varyInfo = null;
  if (flags.vary !== undefined) {
    vary = Number(flags.vary);
    if (!Number.isInteger(vary) || vary < 0) {
      console.log(`vary: expected a non-negative integer, got ${JSON.stringify(flags.vary)}`);
      return 1;
    }
  } else {
    varyInfo = pickNextVary({
      form: formId,
      variant,
      topic,
      outDir,
      libraryDir,
      excludePath: absOut,
    });
    vary = varyInfo.vary;
  }

  const spec = { ...structuredClone(baseSpec) };
  for (const k of ['op', 'in', 'use', 'recipe', 'kept']) delete spec[k];
  spec.id = deriveIdFromPath(outArg);
  spec.pattern = patternId;
  spec.form = formId;
  if (variant) spec.variant = variant;
  else delete spec.variant;
  if (topic) spec.topic = topic;
  if (spec.look == null) spec.look = profile.look || 'plate';
  if (spec.pal == null) spec.pal = profile.pal || 'rose';
  if (spec.motion == null) spec.motion = profile.motion || 'calm';
  if (spec.seed == null) spec.seed = 1;
  spec.vary = vary;

  const needs = Array.isArray(pattern.needs) ? pattern.needs : [];
  const firstParam = pickFirstDrivableParam(form, spec);

  if (needs.includes('driver')) {
    if (!spec.driver) {
      if (!firstParam) {
        console.log(`FAIL ${spec.id} | pattern ${patternId} needs a form parameter | fix: pick a pattern without a driver`);
        return 1;
      }
      // A form whose parameter range depends on its data names a working sweep in its own example.
      const exD = form.example && form.example.driver;
      spec.driver = exD && exD.param === firstParam && exSpec ? structuredClone(exD) : buildDriver(firstParam, form.params[firstParam]);
    }
  } else {
    delete spec.driver;
  }

  if (needs.includes('b')) {
    if (!spec.b) {
      if (firstParam) {
        const pd = form.params[firstParam];
        const cur = (spec.params && spec.params[firstParam] != null) ? spec.params[firstParam] : pd.default;
        spec.b = { params: { [firstParam]: pickDistinctParamVal(pd, cur) } };
      } else {
        spec.b = { data: structuredClone(spec.data) };
      }
    }
  } else {
    delete spec.b;
  }

  const comps = Array.isArray(pattern.comps) && pattern.comps.length ? pattern.comps : ['timed'];
  const checkComp = comps.includes('static') ? 'static' : comps[0];
  const checkTarget = checkComp === 'static' ? 'slide' : 'html';
  const r = Ink.resolve(spec, { comp: checkComp, target: checkTarget });
  if (!r.ok) {
    const err = r.errors[0];
    console.log(`FAIL ${spec.id} | ${err} | fix: ${suggestFix(err)}`);
    return 1;
  }

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(absOut, JSON.stringify(spec, null, 2) + '\n', 'utf8');
  console.log(outArg);
  if (flags.why && varyInfo) {
    const usedStr = varyInfo.used.length ? varyInfo.used.join(',') : 'none';
    console.log(`why: vary=${vary} (used: ${usedStr}; scanned ${varyInfo.matches.length} matching spec(s))`);
  }
  return 0;
}
